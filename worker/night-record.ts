import { DurableObject } from "cloudflare:workers";
import { fetchKrwOracle, nightGET, type FxSnap } from "../src/lib/night-api";
import type { FxSlot, NightData } from "../src/lib/night";
import { KRX_CODES, currentFxSlot, kstIsoDay, nextFxAlarm } from "../src/lib/night";
import { openMinute } from "../src/lib/poll";
import { rowFrom, stockRowsFrom, summarize, summarizeStocks, type RecordRow, type StockRow } from "../src/lib/night-record";

/**
 * 추정 적중 기록 및 원/달러 기준 환율 스냅샷 저장소.
 * - rec / stock_rec: 거래일마다 '09:00 직전 추정값 vs KRX 주간 시가' 한 줄.
 * - fx_snap: 평일 09:00·15:30 KST의 Hyperliquid xyz:KRW 오라클 스냅샷(alarm()으로 자동 기록, 야후 파이낸스 불필요).
 */
const TRY_MS = 5 * 60_000;
const FX_KEEP_DAYS = 60;

/** 배포 직후 첫 알람 전 공백을 막기 위한 직전 2거래일 15:30 KST 초기 시드(INSERT OR IGNORE라 기존·실측 값을 덮어쓰지 않음) */
const FX_SEED: [day: string, slot: FxSlot, rate: number][] = [
  ["2026-12-15", "1530", 1344.28],
  ["2026-12-16", "1530", 1349.68],
];

export class NightRecord extends DurableObject {
  private tried = 0;

  constructor(ctx: DurableObjectState, env: Cloudflare.Env) {
    super(ctx, env);
    ctx.storage.sql.exec(
      `CREATE TABLE IF NOT EXISTS rec (day TEXT PRIMARY KEY, est REAL NOT NULL, open REAL NOT NULL, base REAL NOT NULL,
         base_kind TEXT NOT NULL, weekend INTEGER NOT NULL, at INTEGER NOT NULL);`,
    );
    ctx.storage.sql.exec(
      `CREATE TABLE IF NOT EXISTS stock_rec (day TEXT NOT NULL, coin TEXT NOT NULL, est REAL NOT NULL, open REAL NOT NULL, base REAL NOT NULL,
         at INTEGER NOT NULL, PRIMARY KEY (day, coin));`,
    );
    ctx.storage.sql.exec(
      `CREATE TABLE IF NOT EXISTS fx_snap (day TEXT NOT NULL, slot TEXT NOT NULL, rate REAL NOT NULL, at INTEGER NOT NULL,
         PRIMARY KEY (day, slot));`,
    );
    for (const [day, slot, rate] of FX_SEED) {
      ctx.storage.sql.exec(`INSERT OR IGNORE INTO fx_snap (day, slot, rate, at) VALUES (?, ?, ?, ?)`, day, slot, rate, 0);
    }
  }

  private rows(): RecordRow[] {
    return this.ctx.storage.sql
      .exec<{ day: string; est: number; open: number; base: number; base_kind: string; weekend: number }>(`SELECT * FROM rec ORDER BY day DESC LIMIT 120`)
      .toArray()
      .map((r) => ({ day: r.day, est: r.est, open: r.open, base: r.base, baseKind: r.base_kind === "close" ? "close" : "est", weekend: !!r.weekend }));
  }

  private stockRows(): StockRow[] {
    return this.ctx.storage.sql
      .exec<{ day: string; coin: string; est: number; open: number; base: number }>(`SELECT * FROM stock_rec ORDER BY day DESC LIMIT 120`)
      .toArray()
      .map((r) => ({ day: r.day, coin: r.coin, est: r.est, open: r.open, base: r.base }));
  }

  private readFxOne(day: string | null, slot: FxSlot): number | null {
    if (!day) return null;
    const row = this.ctx.storage.sql
      .exec<{ rate: number }>(`SELECT rate FROM fx_snap WHERE day = ? AND slot = ?`, day, slot)
      .toArray()[0];
    return row && row.rate > 0 ? row.rate : null;
  }

  private readFx(q: { closeDay: string; atCloseDay: string; atOpenDay: string | null }): FxSnap {
    return {
      close: this.readFxOne(q.closeDay, "1530"),
      atClose: this.readFxOne(q.atCloseDay, "1530"),
      atOpen: this.readFxOne(q.atOpenDay, "0900"),
    };
  }

  private saveFx(day: string, slot: FxSlot, rate: number, now = Date.now()) {
    if (!(rate > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return;
    this.ctx.storage.sql.exec(`INSERT OR IGNORE INTO fx_snap (day, slot, rate, at) VALUES (?, ?, ?, ?)`, day, slot, rate, now);
    const cutoff = kstIsoDay(now - FX_KEEP_DAYS * 86_400_000);
    this.ctx.storage.sql.exec(`DELETE FROM fx_snap WHERE day < ?`, cutoff);
  }

  /** 다음 평일 09:00 또는 15:30 KST 알람이 없으면 예약한다 */
  private async ensureFxAlarm() {
    const now = Date.now();
    const cur = await this.ctx.storage.getAlarm();
    if (cur == null || cur <= now) await this.ctx.storage.setAlarm(nextFxAlarm(now));
  }

  /** 평일 09:00·15:30 KST에 자동 깨어나 xyz:KRW 오라클을 저장하고 다음 슬롯 알람을 예약한다 */
  async alarm() {
    const now = Date.now();
    const slot = currentFxSlot(now);
    if (slot) {
      const rate = await fetchKrwOracle().catch(() => null);
      if (rate != null) this.saveFx(slot.day, slot.slot, rate, now);
    }
    // 2분 여유를 두어 알람이 몇 초 일찍 깨어나도 같은 슬롯에 재예약되지 않게 한다
    await this.ctx.storage.setAlarm(nextFxAlarm(now + 2 * 60_000));
  }

  /** 오늘 KOSPI200 줄과 종목 두 줄이 모두 있는지 */
  private complete(today: string) {
    const stocks = this.ctx.storage.sql.exec<{ n: number }>(`SELECT COUNT(*) AS n FROM stock_rec WHERE day = ?`, today).one().n;
    return this.rows()[0]?.day === today && stocks >= Object.keys(KRX_CODES).length;
  }

  /** 장중이고 오늘 줄이 없으면 /api/night 를 읽어 채운다(5분에 한 번까지) */
  async fill(origin: string, force = false) {
    const now = Date.now();
    if (!force && now - this.tried < TRY_MS) return;
    this.tried = now;
    const res = await nightGET(new Request(`${origin}/api/night`), {
      read: async (q) => this.readFx(q),
      save: async (day, slot, rate) => this.saveFx(day, slot, rate),
    });
    if (!res.ok) return;
    const data = (await res.json()) as NightData;
    for (const r of stockRowsFrom(data))
      this.ctx.storage.sql.exec(
        `INSERT OR IGNORE INTO stock_rec (day, coin, est, open, base, at) VALUES (?, ?, ?, ?, ?, ?)`,
        r.day,
        r.coin,
        r.est,
        r.open,
        r.base,
        now,
      );
    const row = rowFrom(data);
    if (!row) return;
    // 같은 날은 처음 받은 값 그대로 둔다(시가는 하루 한 번 정해진다)
    this.ctx.storage.sql.exec(
      `INSERT OR IGNORE INTO rec (day, est, open, base, base_kind, weekend, at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      row.day,
      row.est,
      row.open,
      row.base,
      row.baseKind,
      row.weekend ? 1 : 0,
      now,
    );
  }

  async fetch(req: Request) {
    await this.ensureFxAlarm().catch(() => undefined);
    const url = new URL(req.url);
    if (url.pathname === "/__fx") {
      if (req.method === "POST") {
        const body = (await req.json().catch(() => null)) as { day?: string; slot?: FxSlot; rate?: number } | null;
        if (body?.day && (body.slot === "0900" || body.slot === "1530") && typeof body.rate === "number") {
          this.saveFx(body.day, body.slot, body.rate);
        }
        return Response.json({ ok: true });
      }
      const closeDay = url.searchParams.get("closeDay") ?? "";
      const atCloseDay = url.searchParams.get("atCloseDay") ?? "";
      const atOpenDay = url.searchParams.get("atOpenDay") || null;
      return Response.json(this.readFx({ closeDay, atCloseDay, atOpenDay }), { headers: { "Cache-Control": "no-store" } });
    }
    const kst = new Date(Date.now() + 9 * 3600_000);
    const hm = kst.getUTCHours() * 60 + kst.getUTCMinutes();
    const today = kst.toISOString().slice(0, 10);
    const have = this.complete(today);
    if (!have && hm >= openMinute(Date.now()) + 20 && hm < 15 * 60 + 45) await this.fill(url.origin, url.searchParams.has("force")).catch(() => undefined);
    return Response.json({ ...summarize(this.rows(), 120), stocks: summarizeStocks(this.stockRows()) }, { headers: { "Cache-Control": "no-store" } });
  }
}
