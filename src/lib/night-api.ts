import {
  DEX,
  EXTRA_COINS,
  MAIN_COINS,
  REF_RULES,
  US_INDEX_COINS,
  WEEKEND_COINS,
  sparkEnd,
  lastRefTime,
  usWeekend,
  fridayRef,
  US_WEEKEND_COINS,
  refPrice,
  fxRefTime,
  kstIsoDay,
  currentFxSlot,
  weekendRef,
  HL_INFO,
  INPUTS,
  KRX_CODES,
  assemble,
  isExpiryDay,
  kstYmd,
  markOf,
  nightWindow,
  stepFor,
  windowSpark,
  priceAt,
  type FxSlot,
  type NightInput,
  type Candle,
  type NightData,
  type NightWindow,
  type Premium,
} from "./night";
import { openMinute } from "./poll";

/**
 * /api/night 응답. Workers 진입점(worker/index.ts)이 Next.js를 거치지 않고 바로 부른다(Next 라우트는 개발용).
 * 코스피200 야간 추정 자료. 현재가(요청 1개)는 5초, 차트 캔들(종목마다 1개)과 KR200 시간별 프리미엄은 1분,
 * KRX 선물 주간 종가는 몇 시간에 한 번만 원천에서 받도록 Workers 엣지 캐시에 따로 담는다.
 */
const TTL = 5;
const CANDLE_TTL = 60;
const MIN = 60_000;

type Cache = { match(k: Request): Promise<Response | undefined>; put(k: Request, r: Response): Promise<void> };

async function info<T>(body: unknown): Promise<T> {
  const r = await fetch(HL_INFO, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`hyperliquid ${r.status}`);
  return r.json() as Promise<T>;
}

const coins = INPUTS.map((i) => i.coin);

async function loadCandles(now: number, interval: string, from: number, to: number) {
  const [series, funding] = await Promise.all([
    Promise.all(
      coins.map((c) =>
        info<{ t: number; c: string }[]>({ type: "candleSnapshot", req: { coin: `${DEX}:${c}`, interval, startTime: from, endTime: to } }).catch(() => null),
      ),
    ),
    // 시간마다 정산한 KR200 평균 프리미엄: 지난 시각의 기준가를 체결가에서 되짚는 데 쓴다
    info<{ time: number; premium: string }[]>({ type: "fundingHistory", coin: `${DEX}:KR200`, startTime: from }).catch(() => []),
  ]);
  const candles: Record<string, Candle[]> = {};
  const failed: string[] = [];
  coins.forEach((c, i) => {
    const s = series[i];
    if (!s) failed.push(c);
    candles[c] = (s ?? []).map((k) => ({ t: k.t, c: Number(k.c) })).sort((a, b) => a.t - b.t);
  });
  const prem: Premium[] = funding.map((x) => ({ t: x.time, p: Number(x.premium) })).filter((x) => Number.isFinite(x.p));
  return { at: now, candles, prem, failed };
}

/** 원천이 일부 종목을 거절(429 등)하면 그 종목은 마지막으로 받은 봉을 쓰고, 빈 결과를 오래 캐시하지 않는다 */
const LAST_GOOD_TTL = 1800;
const RETRY_TTL = 5;

async function candlesFor(cache: Cache | undefined, base: string, now: number, interval: string, from: number, to: number) {
  const key = new Request(new URL(`/api/night/candles?${interval}-${from}`, base).toString());
  const lastKey = new Request(new URL(`/api/night/candles-last?${interval}-${from}`, base).toString());
  const hit = await cache?.match(key).catch(() => undefined);
  if (hit) return (await hit.json()) as Awaited<ReturnType<typeof loadCandles>>;
  const got = await loadCandles(now, interval, from, to);
  if (got.failed.length) {
    const last = await cache
      ?.match(lastKey)
      .then((r) => (r ? (r.json() as Promise<Awaited<ReturnType<typeof loadCandles>>>) : undefined))
      .catch(() => undefined);
    for (const c of got.failed) if (last?.candles?.[c]?.length) got.candles[c] = last.candles[c];
  } else {
    await cache?.put(lastKey, Response.json(got, { headers: { "Cache-Control": `public, max-age=${LAST_GOOD_TTL}` } })).catch(() => undefined);
  }
  const ttl = got.failed.length ? RETRY_TTL : CANDLE_TTL;
  await cache?.put(key, Response.json(got, { headers: { "Cache-Control": `public, max-age=${ttl}` } })).catch(() => undefined);
  return got;
}

const EXTRA_TTL = 300;
const DAY = 24 * 60 * MIN;

type Close = { t: number; c: number };

/** 대시보드 추가 카드의 15분봉 종가(야간 구간 시작 전부터). 원천 호출을 아끼려고 5분 단위로 묶어 캐시한다 */
async function extraCandlesFor(cache: Cache | undefined, base: string, now: number, win: NightWindow) {
  const slot = Math.floor(now / (EXTRA_TTL * 1000));
  const key = new Request(new URL(`/api/night/extra5?${slot}`, base).toString());
  const hit = await cache?.match(key).catch(() => undefined);
  if (hit) return (await hit.json()) as Record<string, Close[]>;
  // 등락률 기준 시각(전일 미국 마감·정산, 09:00)의 가격도 이 봉에서 찾으므로 가장 이른 기준보다 30분 앞부터
  const earliest = Math.min(...Object.values(REF_RULES).map((r) => lastRefTime(now, r)));
  // 미국 주말에는 금요일 하루 등락(목요일 마감 대비)도 내므로 사흘 더 앞부터
  const from = Math.min(earliest - 30 * MIN - (usWeekend(now) ? 3 * DAY : 0), win.start - 60 * MIN);
  const dexCoins = [...EXTRA_COINS, ...US_INDEX_COINS];
  const all = [...dexCoins.map((c) => [c, `${DEX}:${c}`]), ...MAIN_COINS.map((c) => [c, c])];
  const series = await Promise.all(
    all.map(([, coin]) =>
      info<{ t: number; c: string }[]>({ type: "candleSnapshot", req: { coin, interval: "15m", startTime: from, endTime: now } }).catch(() => null),
    ),
  );
  const got: Record<string, Close[]> = {};
  const failed: string[] = [];
  all.forEach(([c], i) => {
    const s = series[i];
    if (!s) failed.push(c);
    got[c] = (s ?? []).sort((a, b) => a.t - b.t).map((k) => ({ t: k.t, c: Number(k.c) })).filter((k) => k.c > 0);
  });
  // 일부가 거절되면 그 종목은 마지막으로 받은 봉으로 채우고 잠깐만 캐시해 곧 다시 받는다
  const lastKey = new Request(new URL("/api/night/extra-last", base).toString());
  if (failed.length) {
    const last = await cache
      ?.match(lastKey)
      .then((r) => (r ? (r.json() as Promise<Record<string, Close[]>>) : undefined))
      .catch(() => undefined);
    for (const c of failed) if (last?.[c]?.length) got[c] = last[c];
  } else {
    await cache?.put(lastKey, Response.json(got, { headers: { "Cache-Control": `public, max-age=${LAST_GOOD_TTL}` } })).catch(() => undefined);
  }
  const ttl = failed.length ? 15 : EXTRA_TTL;
  await cache?.put(key, Response.json(got, { headers: { "Cache-Control": `public, max-age=${ttl}` } })).catch(() => undefined);
  return got;
}

const NAVER = {
  "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
  referer: "https://finance.naver.com/",
};

/** KRX 코스피200 선물(FUT) 또는 현물(KPI200) 그날 주간 종가(네이버 증권 일봉, 없으면 실시간 시세 마감 값) */
async function loadIndexClose(symbol: "FUT" | "KPI200", win: NightWindow) {
  const ymd = kstYmd(win.start);
  const day = await fetch(`https://fchart.stock.naver.com/siseJson.nhn?symbol=${symbol}&requestType=1&startTime=${ymd}&endTime=${ymd}&timeframe=day`, {
    headers: NAVER,
  })
    .then((r) => (r.ok ? r.text() : ""))
    .catch(() => "");
  // ["20261022", 시가, 고가, 저가, 종가, 거래량, …]
  const row = new RegExp(`\\[\\s*"${ymd}"\\s*,\\s*[\\d.]+\\s*,\\s*[\\d.]+\\s*,\\s*[\\d.]+\\s*,\\s*([\\d.]+)`).exec(day);
  if (row && Number(row[1]) > 0) return Number(row[1]);
  const rt = await fetch(`https://polling.finance.naver.com/api/realtime/domestic/index/${symbol}`, { headers: NAVER })
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
  const d = (rt as { datas?: { closePriceRaw?: string; marketStatus?: string; localTradedAt?: string }[] } | null)?.datas?.[0];
  const v = Number(d?.closePriceRaw);
  return d?.marketStatus === "CLOSE" && d.localTradedAt?.slice(0, 10).replace(/-/g, "") === ymd && v > 0 ? v : null;
}

/** YYYYMMDD 그날 정규장 개장 시각 HHMM(새해 첫 거래일 1000) */
function openHHMM(ymd: string) {
  const m = openMinute(Date.parse(`${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}T12:00:00+09:00`));
  return `${String(Math.floor(m / 60)).padStart(2, "0")}${String(m % 60).padStart(2, "0")}`;
}

type MinuteBar = { localDateTime?: string; currentPrice?: number; openPrice?: number };

/**
 * 네이버 1분봉(api.stock.naver.com chart minute, KRX)에서 그날(ymd) 정규장 값을 읽는다.
 *  - close: 15:30 봉(종가 단일가)의 가격 = 정규장 종가
 *  - open: 09:00 봉의 시가 = 정규장 시가
 * 실시간 시세의 closePrice는 KRX 애프터마켓(~20:00)까지 따라 움직여 정규장 종가가 아니다
 * (2026-11-11 삼성전자 정규장 종가 206,000 대 20:00 값 208,000). 그 봉이 아직 없으면 null.
 */
export function regularFromMinutes(rows: MinuteBar[] | null | undefined, ymd: string, kind: "close" | "open"): number | null {
  const at = `${ymd}${kind === "close" ? "153000" : `${openHHMM(ymd)}00`}`;
  const bar = rows?.find((r) => r.localDateTime === at);
  const v = Number(kind === "close" ? bar?.currentPrice : bar?.openPrice);
  return v > 0 ? v : null;
}

async function loadRegular(code: string, ymd: string, kind: "close" | "open") {
  const o = openHHMM(ymd);
  const [from, to] = kind === "close" ? ["1525", "1531"] : [o, `${o.slice(0, 2)}${String(Number(o.slice(2)) + 1).padStart(2, "0")}`];
  const rows = await fetch(`https://api.stock.naver.com/chart/domestic/item/${code}/minute?startDateTime=${ymd}${from}&endDateTime=${ymd}${to}`, { headers: NAVER })
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
  return regularFromMinutes(Array.isArray(rows) ? (rows as MinuteBar[]) : null, ymd, kind);
}

/** 종목이 늘면 그날 받아 둔 종가·시가 캐시를 새로 받게 캐시 키에 종목 목록을 넣는다 */
const CODES_KEY = Object.keys(KRX_CODES).join(",");

/** KRX 정규장 종가(15:30)는 야간 구간 시작(15:45)보다 15분 앞이다 */
const KRX_CLOSE_LAG = 15 * MIN;

/**
 * 원화 환산 종목을 KRX 종가 기준으로 바꾼다: 원화 가격 = 종가 × (지금 원화 환산값 ÷ 종가 시각 원화 환산값), 등락률은 그 배율.
 * 원화 환산값 = 무기한선물 × 원/달러라 밤사이 환율 변화도 들어간다. 원/달러 가격이 없으면 무기한선물 배율만 쓴다.
 * 무기한선물 × 원/달러를 그대로 종가와 견주면 환율·웃돈 때문에 수준이 어긋나 등락률이 1% 안팎 틀어진다(2026-11-11 삼성 −0.98%).
 * 종가나 종가 시각 가격이 없으면, 또는 배율이 30% 넘게 벗어나면(자료 오류) 그대로 둔다.
 */
export function krxRatio(price: number, ref: number | null | undefined, fx?: number | null, refFx?: number | null): number | null {
  if (!(price > 0) || !ref) return null;
  const r = fx && refFx ? (price * fx) / (ref * refFx) : price / ref;
  return Math.abs(r - 1) < 0.3 ? r : null;
}

export function toKrxClose(i: NightInput, close: number | null | undefined, ref: number | null | undefined, fx?: number | null, refFx?: number | null): NightInput {
  const r = close && i.krw ? krxRatio(i.price, ref, fx, refFx) : null;
  if (!close || r == null) return i;
  return { ...i, krw: Math.round(close * r), chg: Math.round((r - 1) * 10000) / 100, krxClose: close };
}

/** 삼성전자·SK하이닉스 그날 KRX 정규장 종가(15:30). 15:45 뒤부터 받고, 받으면 6시간, 못 받으면 5분 둔다 */
async function stockClosesFor(cache: Cache | undefined, base: string, now: number, win: NightWindow) {
  if (now < win.start) return {};
  const ymd = kstYmd(win.start);
  const key = new Request(new URL(`/api/night/stock-close-regular?${ymd}&${CODES_KEY}`, base).toString());
  const hit = await cache?.match(key).catch(() => undefined);
  if (hit) return (await hit.json()) as Record<string, number | null>;
  const entries = await Promise.all(Object.entries(KRX_CODES).map(async ([coin, code]) => [coin, await loadRegular(code, ymd, "close").catch(() => null)] as const));
  const got = Object.fromEntries(entries);
  const age = Object.values(got).every((v) => v != null) ? 6 * 3600 : 300;
  await cache?.put(key, Response.json(got, { headers: { "Cache-Control": `public, max-age=${age}` } })).catch(() => undefined);
  return got;
}

/**
 * 장중(구간이 끝난 뒤) 그날 KRX 코스피200 선물 주간 시가. 네이버 실시간 시세(최근월 연결)에서 그날 체결된 값만 쓴다.
 * 받으면 6시간, 못 받으면 5분 둔다(네이버 선물 시세는 20분 늦게 들어온다)
 */
async function openFor(cache: Cache | undefined, base: string, now: number, win: NightWindow) {
  if (win.live || now < win.end) return null;
  const ymd = kstYmd(win.end);
  const key = new Request(new URL(`/api/night/open?${ymd}`, base).toString());
  const hit = await cache?.match(key).catch(() => undefined);
  if (hit) return ((await hit.json()) as { open: number | null }).open;
  const rt = await fetch("https://polling.finance.naver.com/api/realtime/domestic/index/FUT", { headers: NAVER })
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
  const open = futOpenFromRt((rt as { datas?: FutRt[] } | null)?.datas?.[0], ymd);
  await cache?.put(key, Response.json({ open }, { headers: { "Cache-Control": `public, max-age=${open == null ? 300 : 6 * 3600}` } })).catch(() => undefined);
  return open;
}

/** 장중 그날 삼성전자·SK하이닉스 KRX 정규장 시가(09:00 1분봉 시가). 받으면 6시간, 못 받으면 5분 둔다 */
async function stockOpensFor(cache: Cache | undefined, base: string, now: number, win: NightWindow) {
  if (win.live || now < win.end) return {};
  const ymd = kstYmd(win.end);
  const key = new Request(new URL(`/api/night/stock-open-regular?${ymd}&${CODES_KEY}`, base).toString());
  const hit = await cache?.match(key).catch(() => undefined);
  if (hit) return (await hit.json()) as Record<string, number | null>;
  const entries = await Promise.all(Object.entries(KRX_CODES).map(async ([coin, code]) => [coin, await loadRegular(code, ymd, "open").catch(() => null)] as const));
  const got = Object.fromEntries(entries);
  const age = Object.values(got).every((v) => v != null) ? 6 * 3600 : 300;
  await cache?.put(key, Response.json(got, { headers: { "Cache-Control": `public, max-age=${age}` } })).catch(() => undefined);
  return got;
}

/**
 * 원/달러 기준 환율. trade.xyz 원/달러 무기한선물(xyz:KRW)은 체결이 없어 캔들이 비지만,
 * metaAndAssetCtxs의 oraclePx는 매초 실시간 원/달러를 제공한다.
 * NightRecord Durable Object의 alarm()이 평일 09:00·15:30 KST의 xyz:KRW 오라클을 저장하고,
 * 여기서는 저장된 기준 환율과 현재 xyz:KRW 오라클(5초 갱신)을 같은 원천끼리 비교해 등락률·종목 환율 변동을 계산한다.
 */
export type FxSnap = {
  /** 전 거래일 서울 15:30 xyz:KRW 오라클 (원/달러 카드 등락 기준) */
  close: number | null;
  /** 야간 구간 기준일 15:30 xyz:KRW 오라클 (삼성·하이닉스·현대차 KRX 종가 환산 기준) */
  atClose: number | null;
  /** 다음 거래일 09:00 xyz:KRW 오라클 (장중 적중 기록용) */
  atOpen: number | null;
};

export type FxStore = {
  read(q: { closeDay: string; atCloseDay: string; atOpenDay: string | null }): Promise<FxSnap | null>;
  save?(day: string, slot: FxSlot, rate: number): Promise<void>;
};

/** Hyperliquid trade.xyz에서 현재 xyz:KRW 오라클(fallback markPx)을 읽는다(NightRecord alarm() 전용) */
export async function fetchKrwOracle(): Promise<number | null> {
  const ctx = await info<[{ universe: { name: string }[] }, HlCtx[]]>({ type: "metaAndAssetCtxs", dex: DEX });
  const i = ctx[0].universe.findIndex((u) => u.name === `${DEX}:KRW`);
  if (i < 0) return null;
  const v = Number(ctx[1][i]?.oraclePx ?? ctx[1][i]?.markPx);
  return Number.isFinite(v) && v > 0 ? v : null;
}

async function fxFor(cache: Cache | undefined, base: string, now: number, win: NightWindow, store: FxStore | undefined): Promise<FxSnap | null> {
  if (!store) return null;
  const closeDay = kstIsoDay(fxRefTime(now));
  const atCloseDay = kstIsoDay(win.start - KRX_CLOSE_LAG);
  const atOpenDay = !win.live ? kstIsoDay(win.end) : null;
  const key = new Request(new URL(`/api/night/fx-do?${closeDay}-${atCloseDay}-${atOpenDay ?? ""}`, base).toString());
  const hit = await cache?.match(key).catch(() => undefined);
  if (hit) return (await hit.json()) as FxSnap | null;
  const got = await store.read({ closeDay, atCloseDay, atOpenDay }).catch(() => null);
  const full = got != null && got.close != null && got.atClose != null && (atOpenDay == null || got.atOpen != null);
  // 필요한 스냅샷이 모두 채워졌으면 1시간, 아직 알람 전이면 1분만 캐시한다
  await cache?.put(key, Response.json(got, { headers: { "Cache-Control": `public, max-age=${full ? 3600 : 60}` } })).catch(() => undefined);
  return got;
}

type FutRt = { openPriceRaw?: string; localTradedAt?: string };

/** 네이버 선물 실시간 시세에서 그날(ymd) 주간 시가. 다른 날 체결이면 null */
export function futOpenFromRt(d: FutRt | undefined, ymd: string): number | null {
  const v = Number(d?.openPriceRaw);
  if (!d || !(v > 0)) return null;
  return d.localTradedAt?.slice(0, 10).replace(/-/g, "") === ymd ? v : null;
}

/**
 * 주간 종가(선물 FUT + 코스피200 현물 KPI200).
 * 네이버 선물 시세는 20분 늦어 16:05쯤 확정 종가가 들어오므로, 15:45~16:10에는 1분마다 다시 받아 확인한다.
 * 현물 종가는 실측 베이시스(선물 종가 ÷ 현물 종가) 계산에 쓰여 12월 배당락 시즌의 3월물 백워데이션 등을 자동 반영한다.
 * 만기일은 끝나는 월물의 종가라 쓰지 않는다.
 */
async function closeFor(cache: Cache | undefined, base: string, now: number, win: NightWindow): Promise<{ close: number | null; spotClose: number | null }> {
  if (isExpiryDay(win) || now < win.start) return { close: null, spotClose: null };
  const key = new Request(new URL(`/api/night/close2?${win.start}`, base).toString());
  const hit = await cache?.match(key).catch(() => undefined);
  if (hit) return (await hit.json()) as { close: number | null; spotClose: number | null };
  const [close, spotClose] = await Promise.all([
    loadIndexClose("FUT", win).catch(() => null),
    loadIndexClose("KPI200", win).catch(() => null),
  ]);
  const got = { close, spotClose };
  // 받은 첫 한 시간은 10분마다 다시 확인하고, 그 뒤로는 6시간 둔다. 못 받으면 5분 뒤 다시
  const age = now < win.start + 25 * MIN ? 60 : close == null || spotClose == null ? 300 : now < win.start + 75 * MIN ? 600 : 6 * 3600;
  await cache?.put(key, Response.json(got, { headers: { "Cache-Control": `public, max-age=${age}` } })).catch(() => undefined);
  return got;
}

type HlCtx = { markPx?: string; oraclePx?: string; prevDayPx?: string; premium?: string | null };

async function load(now: number, cache: Cache | undefined, base: string, fxStore?: FxStore) {
  const win = nightWindow(now);
  const step = stepFor(win, now);
  const interval = step === 60_000 ? "1m" : "5m";
  // 거래가 드문 종목도 15:45 직전 체결가를 찾도록 두 시간 앞부터 받는다
  const from = win.start - 120 * MIN;
  const [ctx, { candles, prem }, closes, extraCandles, mids, stockClose, open, stockOpen, fx] = await Promise.all([
    info<[{ universe: { name: string }[] }, HlCtx[]]>({ type: "metaAndAssetCtxs", dex: DEX }),
    // 장중에도 작은 카드 선 차트를 지금까지 이으려고 지금까지 받는다(야간 추정선은 구간 끝에서 멈춘다)
    candlesFor(cache, base, now, interval, from, now),
    closeFor(cache, base, now, win),
    extraCandlesFor(cache, base, now, win).catch(() => ({}) as Record<string, Close[]>),
    info<Record<string, string>>({ type: "allMids" }).catch(() => ({}) as Record<string, string>),
    stockClosesFor(cache, base, now, win).catch(() => ({}) as Record<string, number | null>),
    openFor(cache, base, now, win).catch(() => null),
    stockOpensFor(cache, base, now, win).catch(() => ({}) as Record<string, number | null>),
    fxFor(cache, base, now, win, fxStore).catch(() => null),
  ]);
  const marks: Record<string, number | null> = {};
  const extra: NonNullable<NightData["extra"]> = {};
  /**
   * 선은 야간 구간(15:45~09:00) 위에 15:45 가격부터 지금까지. 점선은 등락률 기준 가격(화면이 그린다).
   * 기준은 종목마다 국내 앱과 같은 시각(REF_RULES)의 15분봉 종가, 봉이 없으면 원천의 24시간 전 가격(fallback)
   */
  const extraOf = (c: string, price: number, fallback: number, cs: Close[]) => {
    const rule = REF_RULES[c];
    const prevAt = rule ? lastRefTime(now, rule) : undefined;
    const ref = prevAt != null ? refPrice(cs, prevAt) : null;
    const prev = ref ?? fallback;
    const end = (k: Close) => k.t + 15 * MIN;
    const at = [...cs].reverse().find((k) => end(k) <= win.start)?.c ?? cs.find((k) => end(k) > win.start)?.c;
    // 장중(09:00~15:45)에도 카드 가격(지금)과 맞도록 선을 지금 가격까지 잇는다
    const mid = cs.filter((k) => end(k) > win.start && end(k) <= now).map((k) => [end(k), k.c] as const);
    const last = [now, price] as const;
    const s = at ? windowSpark(win, at, mid, last) : undefined;
    const wk = (WEEKEND_COINS as readonly string[]).includes(c)
      ? weekendRef(win, now, cs, sparkEnd(win, last[0]) - win.start)
      : null;
    const fri = rule && (US_WEEKEND_COINS as readonly string[]).includes(c) ? fridayRef(now, rule, cs) : null;
    return { price, prev: prev > 0 ? prev : null, ...(ref && prevAt ? { prevAt } : {}), ...(s ?? {}), ...(wk ? { wk } : {}), ...(fri ? { fri } : {}) };
  };
  let kr200: HlCtx | undefined;
  let krwCtx: HlCtx | undefined;
  ctx[0].universe.forEach((u, i) => {
    const c = u.name.replace(`${DEX}:`, "");
    if (c === "KR200") kr200 = ctx[1][i];
    if (c === "KRW") krwCtx = ctx[1][i];
    if (coins.includes(c as (typeof coins)[number])) marks[c] = markOf(ctx[1][i]);
    if ((EXTRA_COINS as readonly string[]).includes(c) || (US_INDEX_COINS as readonly string[]).includes(c)) {
      const price = markOf(ctx[1][i]);
      const prev = Number(ctx[1][i]?.prevDayPx);
      if (price) extra[c] = extraOf(c, price, prev, extraCandles[c] ?? []);
    }
  });
  // 기본 거래소 코인(비트코인): 지금 가격은 중간가, 기준은 오늘 09:00에 끝난 15분봉 종가(REF_RULES)
  for (const c of MAIN_COINS) {
    const price = Number(mids[c]);
    const cs = extraCandles[c] ?? [];
    if (price > 0) extra[c] = extraOf(c, price, refPrice(cs, now - DAY) ?? 0, cs);
  }
  const num = (v: string | null | undefined) => (v != null && Number.isFinite(Number(v)) ? Number(v) : null);
  const oracle = num(kr200?.oraclePx);
  const krwPrev = Number(krwCtx?.prevDayPx) || 0;
  const krwOracle = num(krwCtx?.oraclePx) ?? marks.KRW ?? null;
  // 09:00·15:30 KST 스냅샷 구간에 요청이 들어오면 alarm() 보조로 1회만 저장해 둔다(이미 저장돼 있으면 무시)
  const fxSlot = currentFxSlot(now);
  if (fxSlot && krwOracle && krwOracle > 0 && fxStore?.save) {
    const skey = new Request(new URL(`/api/night/fx-saved?${fxSlot.day}-${fxSlot.slot}`, base).toString());
    if (!(await cache?.match(skey).catch(() => undefined))) {
      await fxStore.save(fxSlot.day, fxSlot.slot, krwOracle).catch(() => undefined);
      await cache?.put(skey, new Response("1", { headers: { "Cache-Control": "public, max-age=3600" } })).catch(() => undefined);
    }
  }
  const data = assemble(now, win, candles, marks, step, {
    oracle: oracle && oracle > 0 ? oracle : null,
    premium: num(kr200?.premium),
    prem: prem ?? [],
    close: closes.close,
    spotClose: closes.spotClose,
  });
  if (!data) return data;
  // 원화 환산 종목(삼성전자·SK하이닉스·현대차): 등락률을 그날 KRX 종가 대비로(국내 앱의 시간외 시세와 같은 기준).
  // 종가 시각(15:30) 원화 환산값 대비 배율을 종가에 곱한다 — 환율·웃돈으로 생기는 수준 차이(11/11 약 1%)를 지우고 밤사이 환율 변동은 반영한다.
  // NightRecord DO에 저장된 15:30 xyz:KRW 오라클과 현재 xyz:KRW 오라클(5초 갱신)을 같은 원천끼리 비교한다.
  const closeAt = win.start - KRX_CLOSE_LAG;
  const fxNow = krwOracle ?? data.inputs.find((i) => i.coin === "KRW")?.price;
  const saneFx = (v: number | null | undefined) => (v != null && fxNow != null && Math.abs(fxNow / v - 1) < 0.1 ? v : null);
  const fxClose = saneFx(fx?.atClose) ?? priceAt(candles.KRW ?? [], closeAt)?.c;
  const fxDayClose = saneFx(fx?.close);
  const inputs = data.inputs
    .map((i) => toKrxClose(i, stockClose[i.coin], priceAt(candles[i.coin] ?? [], closeAt)?.c, fxNow, fxClose))
    // 원/달러: 전 거래일 15:30 KST xyz:KRW 오라클 대비(국내 앱과 같은 기준). 스냅샷이 없으면 원천의 24시간 전 가격 대비
    .map((i) =>
      i.coin !== "KRW"
        ? i
        : fxNow != null && fxDayClose != null
          ? { ...i, chg: Math.round((fxNow / fxDayClose - 1) * 10000) / 100, fxClose: Math.round(fxDayClose * 100) / 100 }
          : i.chg == null && krwPrev > 0
            ? { ...i, chg: Math.round((i.price / krwPrev - 1) * 10000) / 100 }
            : i,
    );
  // 장중: 원화 환산 종목의 09:00 추정 원화 가격과 오늘 KRX 시가(적중 기록용)
  const stocks: NonNullable<NightData["stocks"]> = {};
  if (!win.live) {
    const fx9 = saneFx(fx?.atClose) != null ? saneFx(fx?.atOpen) : priceAt(candles.KRW ?? [], win.end)?.c;
    for (const coin of Object.keys(KRX_CODES)) {
      const close = stockClose[coin];
      if (!close) continue;
      const r = krxRatio(priceAt(candles[coin] ?? [], win.end)?.c ?? 0, priceAt(candles[coin] ?? [], closeAt)?.c, fx9, fxClose);
      const o = stockOpen[coin];
      stocks[coin] = { at0900: r == null ? null : Math.round(close * r), open: o != null && Math.abs(o / close - 1) < 0.3 ? o : null, close };
    }
  }
  // 장중: 지난밤 추정과 비교할 오늘 주간 시가(추정값과 3% 넘게 다르면 다른 월물로 보고 버린다)
  const ref = data.at0900 ?? data.est;
  const opened = open != null && Math.abs(open / ref - 1) < 0.03 ? open : null;
  return { ...data, inputs, extra, ...(win.live ? {} : { open: opened, stocks }) };
}

export async function nightGET(req: Request, fxStore?: FxStore) {
  const cache = (globalThis as { caches?: { default?: Cache } }).caches?.default;
  const key = new Request(new URL("/api/night", req.url).toString());
  const hit = await cache?.match(key).catch(() => undefined);
  if (hit) return hit;
  try {
    const data = await load(Date.now(), cache, req.url, fxStore);
    if (!data) return Response.json({ error: "기준 시각 자료가 없습니다" }, { status: 503 });
    const res = Response.json(data, { headers: { "Cache-Control": `public, max-age=${TTL}` } });
    await cache?.put(key, res.clone()).catch(() => undefined);
    return res;
  } catch (e) {
    return Response.json({ error: String(e) }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
