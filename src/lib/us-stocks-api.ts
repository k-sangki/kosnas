import list from "../data/us-stocks.json";
import { DEX, HL_INFO, REF_RULES, closeBy, closeTime, lastRefTime, markOf, usWeekend, type Candle } from "./night";

/**
 * /api/us-stocks 응답: 미국 개별 종목(src/data/us-stocks.json)의 지금 가격과 전일 미국 마감(뉴욕 16:00) 대비 등락.
 * Workers 진입점(worker/index.ts)이 Next.js를 거치지 않고 바로 부른다(Next 라우트는 개발용).
 * 지금 가격(요청 1개)은 15초, 마감 가격(종목마다 1시간봉 1개 — 무료 요금제 하위 요청 50개 안)은 기준 시각이 바뀔 때까지 엣지에 담는다.
 */
const TTL = 15;
const HOUR = 3600_000;
const RULE = REF_RULES.NVDA;
export const US_STOCK_TICKERS = list.map((s) => s.ticker);

export type UsStockQuote = {
  /** 지금 무기한선물 가격 */
  price: number | null;
  /** 직전 미국 마감(뉴욕 16:00) */
  close: number | null;
  /** 그 전 거래일 마감 */
  prev: number | null;
};
export type UsStocksData = {
  updated: number;
  /** 직전 마감 시각(UTC ms) */
  closeAt: number;
  /** 미국 주말(금요일 마감 뒤): 국내 앱처럼 금요일 하루 등락을 보여 준다 */
  weekend: boolean;
  items: Record<string, UsStockQuote>;
};

type Cache = { match(k: Request): Promise<Response | undefined>; put(k: Request, r: Response): Promise<void> };

async function info<T>(body: unknown): Promise<T> {
  const r = await fetch(HL_INFO, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`hyperliquid ${r.status}`);
  return r.json() as Promise<T>;
}

/** 보이는 값: 평일은 지금 가격 vs 직전 마감, 주말은 금요일 마감 vs 그 전 마감(+ 주말 거래는 따로) */
export function shownQuote(q: UsStockQuote | undefined, weekend: boolean) {
  if (!q) return null;
  const now = weekend ? q.close : q.price;
  const base = weekend ? q.prev : q.close;
  if (now == null) return null;
  return { price: now, base, chg: base ? (now / base - 1) * 100 : null };
}

async function loadCloses(closeAt: number, prevAt: number): Promise<Record<string, [number | null, number | null]>> {
  const series = await Promise.all(
    US_STOCK_TICKERS.map((t) =>
      info<{ t: number; c: string }[]>({ type: "candleSnapshot", req: { coin: `${DEX}:${t}`, interval: "1h", startTime: prevAt - 3 * HOUR, endTime: closeAt + HOUR } }).catch(() => []),
    ),
  );
  const out: Record<string, [number | null, number | null]> = {};
  US_STOCK_TICKERS.forEach((t, i) => {
    const cs: Candle[] = series[i].map((k) => ({ t: k.t, c: Number(k.c) })).sort((a, b) => a.t - b.t);
    out[t] = [closeBy(cs, closeAt, HOUR), closeBy(cs, prevAt, HOUR)];
  });
  return out;
}

async function closes(origin: string, cache: Cache | undefined, closeAt: number, prevAt: number) {
  const key = new Request(`${origin}/api/us-stocks/closes?at=${closeAt}`);
  const hit = await cache?.match(key).catch(() => undefined);
  if (hit) return (await hit.json()) as Record<string, [number | null, number | null]>;
  const data = await loadCloses(closeAt, prevAt);
  // 마감 가격이 하나라도 비면 짧게만 담아 곧 다시 받는다
  const full = Object.values(data).filter((v) => v[0] != null).length >= US_STOCK_TICKERS.length * 0.8;
  await cache?.put(key, Response.json(data, { headers: { "Cache-Control": `public, max-age=${full ? 6 * 3600 : 120}` } })).catch(() => undefined);
  return data;
}

export async function usStocksGET(req: Request) {
  const cache = (globalThis as { caches?: { default?: Cache } }).caches?.default;
  const origin = new URL(req.url).origin;
  const key = new Request(`${origin}/api/us-stocks`);
  const hit = await cache?.match(key).catch(() => undefined);
  if (hit) return hit;
  try {
    const now = Date.now();
    // 주말은 금요일 마감·그 전 마감, 평일은 다음 거래일 시작(뉴욕 18:00) 전까지 전 거래일 마감 대비
    const closeAt = usWeekend(now) ? closeTime(now, RULE) : lastRefTime(now, RULE);
    const prevAt = closeTime(closeAt - 1, RULE);
    const [ctx, cl] = await Promise.all([
      info<[{ universe: { name: string }[] }, { markPx?: string; oraclePx?: string }[]]>({ type: "metaAndAssetCtxs", dex: DEX }),
      closes(origin, cache, closeAt, prevAt),
    ]);
    const want = new Set(US_STOCK_TICKERS);
    const items: Record<string, UsStockQuote> = {};
    ctx[0].universe.forEach((u, i) => {
      const t = u.name.replace(`${DEX}:`, "");
      if (want.has(t)) items[t] = { price: markOf(ctx[1][i]), close: cl[t]?.[0] ?? null, prev: cl[t]?.[1] ?? null };
    });
    const data: UsStocksData = { updated: now, closeAt, weekend: usWeekend(now), items };
    const res = Response.json(data, { headers: { "Cache-Control": `public, max-age=${TTL}` } });
    await cache?.put(key, res.clone()).catch(() => undefined);
    return res;
  } catch (e) {
    return Response.json({ error: String(e) }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
