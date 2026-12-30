/**
 * 코스피200 야간 추정.
 *
 * 국내 장이 닫힌 동안(15:45 ~ 다음 거래일 09:00) 해외에서 24시간 거래되는 한국 관련 무기한선물로
 * 코스피200 선물 수준을 추정한다. KRX 야간선물 시세를 받지 않는다(실시간 재배포는 계약이 필요하다).
 *
 * 기준가 방식(2026-10-22~, method "fair"):
 *  - 야간선물 마감(06:00)까지: KR200 무기한선물의 기준가(오라클) × 베이시스 배율.
 *    trade.xyz는 장이 닫힌 동안 KR200 기준가를 코스피200 선물 가격에서 현물 수준으로 환산해 정하므로
 *    (trade.xyz 문서), 만기까지의 이자 몫(연 CARRY_RATE)을 곱해 선물 수준으로 되돌린다.
 *    지난 시각의 기준가는 원천에 없어 체결가를 그 시간의 평균 프리미엄(fundingHistory)으로 나눠 근사한다.
 *  - 06:00 뒤: 06:00 값 × √(EWY 등락 배율 × KR200 등락 배율)(06:00 대비 체결가).
 *  - 등락률 기준: KRX 주간 선물 종가(받으면), 없으면 15:45 추정값.
 * 2026-10-06 ~ 10-21 밤 11번(주간 종가 기준): 06:00 등락률 평균 오차 0.19%p(이전 방식 0.22%p), 방향 11번 모두,
 *   다음 날 코스피200 시가로는 0.35%p(이전 0.41%p, KRX 야간 종가를 그대로 쓰면 0.94%p).
 *   2026-10-22 밤 esignal 야간 추정가는 KR200 기준가의 1.0022~1.0024배였다(이 배율이 그날 1.0023).
 *
 * 이전 방식(method "blend", 기준가를 못 받을 때): 15:45 KR200 체결가 × √(EWY 배율 × KR200 배율)(15:45 대비).
 *  - EWY: 한국 대형주를 담은 미국 ETF(iShares MSCI South Korea)를 따르는 무기한선물. 거래가 많아 매끄럽다.
 *  - KR200: 코스피200을 따르는 무기한선물. 거래가 적어 계단식이지만 지수 자체를 따른다.
 * 원천은 Hyperliquid의 trade.xyz 시장(공개 API, 키 없음).
 */

import { isTradingDay, openMinute } from "./poll";
import { isUsTradingDay, nextDay, usCloseHour } from "./us-days";

export const HL_INFO = "https://api.hyperliquid.xyz/info";
export const DEX = "xyz";

const KST = 9 * 3600_000;
const MIN = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;

/** 화면에 같이 보여 줄 해외 무기한선물. 이름은 trade.xyz 종목 이름이다. */
/** 원화 환산 카드의 KRX 종목 코드(등락률을 그날 KRX 종가 대비로 센다) */
export const KRX_CODES: Record<string, string> = { SMSN: "005930", SKHX: "000660", HYUNDAI: "005380" };

export const INPUTS = [
  { coin: "EWY", label: "EWY(한국 ETF)", unit: "$" },
  { coin: "KR200", label: "KR200 무기한선물", unit: "" },
  { coin: "SP500", label: "S&P 500 무기한선물", unit: "" },
  { coin: "XYZ100", label: "나스닥 100 무기한선물", unit: "" },
  { coin: "KRW", label: "원/달러", unit: "₩" },
  { coin: "SMSN", label: "삼성전자", unit: "$", krw: true },
  { coin: "SKHX", label: "SK하이닉스", unit: "$", krw: true },
  { coin: "HYUNDAI", label: "현대차", unit: "$", krw: true },
] as const;

export type Candle = { t: number; c: number };

/** KST 기준 그 날 00:00 (UTC ms) */
function kstMidnight(ms: number) {
  return Math.floor((ms + KST) / DAY) * DAY - KST;
}
function kstWeekday(ms: number) {
  return new Date(ms + KST).getUTCDay(); // 0 일 … 6 토
}
const isWeekday = (ms: number) => {
  const d = kstWeekday(ms);
  return d >= 1 && d <= 5;
};

export type NightWindow = {
  /** 기준 시각(15:45 KST) */
  start: number;
  /** 다음 거래일 09:00 KST */
  end: number;
  /** 지금이 이 구간 안인가 */
  live: boolean;
};

/**
 * 지금 볼 야간 구간. 국내 거래일 15:45부터 다음 거래일 09:00까지다. 장중(09:00~15:45)에는 지난밤 구간을 돌려준다.
 * 국내 휴장일(poll.ts HOLIDAYS)은 건너뛴다: 휴장일을 거래일로 세면 그날 KRX 종가가 없어
 * 휴장일 15:45의 무기한선물 가격 대비로 등락이 나온다(2026-12-25~27 코스피·삼성·하이닉스·현대차).
 */
export function nightWindow(now: number): NightWindow {
  let day = kstMidnight(now);
  for (let i = 0; i < 10; i++, day -= DAY) {
    const start = day + (15 * 60 + 45) * MIN;
    if (!isTradingDay(day) || start > now) continue;
    let next = day + DAY;
    while (!isTradingDay(next)) next += DAY;
    const end = next + openMinute(next) * MIN;
    return { start, end, live: now < end };
  }
  throw new Error("야간 구간을 찾지 못했다");
}

/** 기준 시각에 끝난 1분봉(시작 시각이 기준 1분 전 이하인 것 중 마지막)의 종가 */
export function priceAt(candles: Candle[], at: number): Candle | undefined {
  let hit: Candle | undefined;
  for (const k of candles) {
    if (k.t <= at - MIN) hit = k;
    else break;
  }
  return hit;
}

export type NightPoint = [t: number, est: number, kr200: number | null];

export type NightSeries = {
  base: number;
  baseEwy: number;
  points: NightPoint[];
};

/**
 * 추정선을 만든다. 점의 시각은 봉이 끝난 시각(시작 + 1분)이다.
 * 기준점이 없으면(자료 부족) null.
 */
export function buildSeries(ewy: Candle[], kr200: Candle[], win: NightWindow, step = MIN): NightSeries | null {
  const e0 = priceAt(ewy, win.start);
  const k0 = priceAt(kr200, win.start);
  if (!e0 || !k0) return null;
  const kr = new Map(kr200.map((k) => [k.t, k.c]));
  const points: NightPoint[] = [];
  let kLast = k0.c; // KR200은 거래가 없는 분이 있어 직전 값을 이어 쓴다
  for (const k of ewy) {
    const t = k.t + step;
    if (kr.has(k.t)) kLast = kr.get(k.t)!;
    if (t <= win.start || t > win.end) continue;
    points.push([t, blend(k0.c, e0.c, k.c, kLast), kr.has(k.t) ? kr.get(k.t)! : null]);
  }
  return { base: k0.c, baseEwy: e0.c, points: [[win.start, k0.c, k0.c], ...points] };
}

/** 코스피200 선물 만기까지 붙는 이자 몫(연율, 금리 − 배당). 2026-10-22 밤 esignal 추정가 ÷ KR200 기준가(1.0022~1.0024)에 맞춘 값 */
export const CARRY_RATE = 0.0171;

/** 그 시각 뒤 첫 코스피200 선물 만기(3·6·9·12월 둘째 목요일, 15:45 KST로 둔다). 휴장으로 앞당겨지는 해는 보지 않는다 */
export function frontExpiry(at: number) {
  const d = new Date(at + KST);
  let y = d.getUTCFullYear();
  let m = Math.floor(d.getUTCMonth() / 3) * 3 + 2; // 0부터 센 달: 2·5·8·11
  for (;;) {
    const first = new Date(Date.UTC(y, m, 1)).getUTCDay(); // 0 일 … 4 목
    const e = Date.UTC(y, m, 1 + ((4 - first + 7) % 7) + 7, 15, 45) - KST;
    if (e > at) return e;
    m += 3;
    if (m > 11) [m, y] = [m - 12, y + 1];
  }
}

/** 기준가(현물 수준)를 선물 수준으로 바꾸는 배율: 1 + 이자 몫 × 만기까지 남은 날 ÷ 365 */
export function carryFactor(at: number) {
  return 1 + (CARRY_RATE * (frontExpiry(at) - at)) / DAY / 365;
}

/**
 * 현물(KR200 기준가)을 최근월 선물 수준으로 바꾸는 배율.
 * 그날 KRX 선물 종가(futClose)와 코스피200 현물 종가(spotClose)가 모두 있고 차이가 3% 안쪽이면
 * 실측 배율(선물 종가 ÷ 현물 종가)을 써서 연말 배당락(3월물 백워데이션)·금리·베이시스 변화를 자동 반영한다.
 * 둘 중 하나가 없거나(만기일·장 마감 직후 등) 3%를 넘게 벗어나면 이자율 기반 carryFactor()로 폴백한다.
 */
export function basisFactor(at: number, futClose?: number | null, spotClose?: number | null) {
  if (futClose != null && futClose > 0 && spotClose != null && spotClose > 0) {
    const r = futClose / spotClose;
    if (Math.abs(r - 1) < 0.03) return r;
  }
  return carryFactor(at);
}

/** 그날이 분기 선물 만기일인가(그날 주간 종가는 끝나는 월물이라 기준으로 쓰지 않는다) */
export const isExpiryDay = (win: NightWindow) => frontExpiry(win.start - MIN) === win.start;

/** KST 날짜(YYYYMMDD) */
export const kstYmd = (ms: number) => new Date(ms + KST).toISOString().slice(0, 10).replace(/-/g, "");

/** 한국거래소 야간선물 마감(구간 시작 다음 날 06:00 KST, 금요일 밤은 토요일 06:00) */
export function nightClose(win: NightWindow) {
  return kstMidnight(win.start) + DAY + 6 * HOUR;
}

/** 시간마다 정산하는 KR200 평균 프리미엄(체결 쪽 가격 ÷ 기준가 − 1). t는 그 시간이 끝난 시각 */
export type Premium = { t: number; p: number };

/**
 * 그 시각이 든 시간(정각에 끝나는 한 시간)의 평균 프리미엄을 돌려주는 함수.
 * 아직 끝나지 않은 시간은 지금 프리미엄, 그것도 없으면 가장 가까운 지난 시간 값, 아무것도 없으면 0.
 */
export function premiumAt(prem: Premium[], live: number | null) {
  const hours = [...new Map(prem.map((x) => [Math.round(x.t / HOUR) * HOUR, x.p]))].sort((a, b) => a[0] - b[0]);
  const by = new Map(hours);
  const lastHour = hours.length ? hours[hours.length - 1][0] : -Infinity;
  return (t: number) => {
    const h = Math.ceil(t / HOUR) * HOUR;
    const hit = by.get(h);
    if (hit != null) return hit;
    if (live != null && h > lastHour) return live;
    let v = hours.length ? hours[0][1] : (live ?? 0);
    for (const [k, p] of hours) if (k < h) v = p;
    return v;
  };
}

/**
 * 기준가 방식 추정선. 06:00(야간 마감)까지는 KR200 체결가 ÷ (1 + 그 시간 평균 프리미엄) × 베이시스 배율,
 * 그 뒤는 06:00 값에서 EWY·KR200 체결가 등락(06:00 대비)을 반반 섞어 잇는다. 기준점이 없으면 null.
 */
export function buildFair(ewy: Candle[], kr200: Candle[], win: NightWindow, prem: (t: number) => number, factor: number, step = MIN, until = win.end) {
  const e0 = priceAt(ewy, win.start);
  const k0 = priceAt(kr200, win.start);
  if (!e0 || !k0) return null;
  const close = nightClose(win);
  const fair = (k: number, t: number) => round2((k / (1 + prem(t))) * factor);
  const kr = new Map(kr200.map((k) => [k.t, k.c]));
  const level0 = fair(k0.c, win.start);
  const points: NightPoint[] = [[win.start, level0, k0.c]];
  // 06:00 뒤 등락의 출발점. 06:00 전 마지막 값과 그때까지의 체결가
  const anchor = { v: level0, e: priceAt(ewy, close)?.c ?? e0.c, k: priceAt(kr200, close)?.c ?? k0.c };
  let kLast = k0.c; // KR200은 거래가 없는 분이 있어 직전 체결가를 이어 쓴다
  let j = 0;
  for (const k of ewy) {
    while (j < kr200.length && kr200[j].t <= k.t) kLast = kr200[j++].c;
    const t = k.t + step;
    if (t <= win.start) continue;
    if (t > until) break;
    let v: number;
    // 장중(09:00 뒤, 2026-11-11 SK "장중에도 따라가게"): KRX가 열려 기준가가 코스피200을 다시 따라가므로 06:00 전처럼 기준가 환산
    if (t <= close) v = anchor.v = fair(kLast, t);
    else if (t > win.end) v = fair(kLast, t);
    else v = round2(anchor.v * Math.sqrt((k.c / anchor.e) * (kLast / anchor.k)));
    points.push([t, v, kr.has(k.t) ? kr.get(k.t)! : null]);
  }
  return { level0, close, anchor, points };
}

/** 그 시각까지 찍힌 마지막 점의 추정값. 그 시각이 아직 안 왔으면 null */
export function valueAt(points: NightPoint[], at: number) {
  if (!points.length || points[points.length - 1][0] < at) return null;
  let v: number | null = null;
  for (const p of points) if (p[0] <= at) v = p[1];
  return v;
}

/** 15:45 대비 EWY·KR200 등락 배율의 기하평균을 기준점에 곱한다 */
export function blend(k0: number, e0: number, eNow: number, kNow: number) {
  return round2(k0 * Math.sqrt((eNow / e0) * (kNow / k0)));
}

export const round2 = (v: number) => Math.round(v * 100) / 100;

export type NightInput = {
  coin: string;
  label: string;
  price: number;
  chg: number | null;
  krw?: number;
  /** 원화 환산 종목의 등락률 기준인 KRX 정규장 종가(받았을 때). 없으면 15:45 무기한선물 가격 대비 */
  krxClose?: number;
  /** 원/달러: 등락률 기준(전 거래일 서울 15:30 종가)을 받았을 때 그 값 */
  fxClose?: number;
  /** 15:45부터 지금까지의 가격(처음 값이 15:45, 많아야 80개) — 작은 카드의 선 차트 */
  spark?: number[];
  /** spark 각 점의 시각을 야간 구간(15:45~09:00) 안의 위치(0~1)로 */
  sparkT?: number[];
};

/** 많아야 n개로 줄인다(처음·끝은 남긴다) */
export function thin<T>(v: T[], n = 80) {
  if (v.length <= n) return v;
  const out: T[] = [];
  for (let k = 0; k < n - 1; k++) out.push(v[Math.floor((k * (v.length - 1)) / (n - 1))]);
  out.push(v[v.length - 1]);
  return out;
}

export type NightData = {
  window: NightWindow;
  /** 계산 방식: fair = 기준가 방식, blend = 15:45 체결가 방식(기준가 자료를 못 받을 때) */
  method: "fair" | "blend";
  /** 등락률 기준값과 그 종류: close = KRX 코스피200 선물 주간 종가, est = 15:45 추정값 */
  base: number;
  baseKind: "close" | "est";
  est: number;
  chg: number;
  chgPct: number;
  high: number;
  low: number;
  kr200: number | null;
  /** KRX 야간선물 마감 시각(06:00)과 그때의 추정값(지났을 때만) */
  nightClose: number;
  at0600: number | null;
  /** 장중에만: 09:00(지난밤 구간 끝) 추정값. 장중에는 est가 지금 값이라 시가와는 이 값을 견준다 */
  at0900?: number | null;
  /** 장중(구간이 끝난 뒤) 그날 KRX 코스피200 선물 주간 시가(받았을 때) — 추정 오차를 잰다 */
  open?: number | null;
  /** 장중에만: 원화 환산 종목의 '09:00 추정 원화 가격 vs 그날 KRX 시가'(KRX 종가 대비 배율 방식) — 적중 기록용 */
  stocks?: Record<string, { at0900: number | null; open: number | null; close: number }>;
  /** 기준가를 선물 수준으로 바꾼 배율(기준가 방식일 때) */
  factor?: number;
  points: NightPoint[];
  inputs: NightInput[];
  /** 지금 가격과 등락 기준 가격(prevAt 시각), 24시간 선 차트를 싣는 무기한선물(대시보드 추가 카드용) */
  extra?: Record<string, { price: number; prev: number | null; prevAt?: number; spark?: number[]; sparkT?: number[]; wk?: WeekendRef; fri?: FridayRef }>;
  updated: number;
};

/**
 * 맨 위 카드의 상태(2026-11-10 SK 사양표).
 *  - night: 15:45 ~ 다음 거래일 09:00(금요일 밤은 토요일 06:00 야간선물 마감까지)
 *  - weekend: 토요일 06:00 ~ 월요일 09:00 — 월요일 시작 추정가. 휴장일을 낀 구간도 같다(야간 마감 뒤 ~ 다음 거래일 09:00)
 *  - day: 09:00 ~ 15:45 장중 — 어젯밤(주말) 추정 vs 오늘 시가
 */
export type BoardState = "night" | "weekend" | "day";
export function boardState(win: NightWindow, now: number): BoardState {
  if (!win.live) return "day";
  return spansClosed(win) && now >= nightClose(win) ? "weekend" : "night";
}

/** 주말이나 휴장일을 낀 구간인가(다음 날 바로 열리지 않는다) */
export const spansClosed = (win: Pick<NightWindow, "start" | "end">) => win.end - win.start > DAY;

/** KST 요일 이름("목요일") — 구간 시작·끝을 부를 때 */
export const kstDayName = (ms: number) => `${"일월화수목금토"[kstWeekday(ms)]}요일`;

/** 그 시각까지 남은 시간을 "N시간 M분"으로(1분 안이면 "곧") */
export function untilText(to: number, now: number) {
  const m = Math.ceil((to - now) / MIN);
  if (m <= 1) return "곧";
  const h = Math.floor(m / 60);
  return h ? `${h}시간 ${m % 60}분` : `${m}분`;
}

/** 다음 야간 추정 시작(그날 15:45 KST, 장중에 쓴다) */
export const nextNightStart = (now: number) => kstMidnight(now) + (15 * 60 + 45) * MIN;

/** 주말 구간의 날짜 경계(토·일·월 00:00 KST) 중 x0~x1 안에 드는 것 */
export function dayBounds(x0: number, x1: number) {
  const out: { at: number; label: string }[] = [];
  for (let k = kstMidnight(x0) + DAY; k < x1; k += DAY) out.push({ at: k, label: "일월화수목금토"[kstWeekday(k)] + "요일" });
  return out;
}

/** 평일 하룻밤 구간 길이(15:45~다음 날 09:00) */
export const NIGHT_SPAN = (17 * 60 + 15) * MIN;

/**
 * 차트 가로축의 끝. 보통은 구간 끝(다음 거래일 09:00)이지만 주말을 낀 구간(금요일 15:45~월요일 09:00)은
 * 처음에는 평일과 같은 길이(토요일 09:00)까지만 보이고, 그 뒤로는 마지막 점까지 늘린다.
 */
export function chartEnd(win: NightWindow, last: number) {
  return Math.min(win.end, Math.max(win.start + NIGHT_SPAN, last));
}

/**
 * 작은 카드 선 차트의 가로축 끝. 야간 구간 안에서는 chartEnd와 같고, 구간이 끝난 장중(09:00~15:45)에는
 * 지금 가격까지 이어 그리도록 마지막 점(지금)까지 늘린다. 카드 가격은 지금 값인데 선만 09:00에 멈추면 둘이 어긋난다.
 */
export function sparkEnd(win: NightWindow, last: number) {
  return Math.max(chartEnd(win, last), last);
}

/**
 * 작은 카드의 선 차트 자료. 가로축은 야간 구간 전체(15:45~09:00)라 아직 오지 않은 시간은 비어 보인다.
 * at = 15:45 가격, mid = 구간 안 [시각, 가격], last = 지금 [시각, 가격]
 */
export function windowSpark(win: NightWindow, at: number, mid: readonly (readonly [number, number])[], last: readonly [number, number] | null) {
  const pts = thin([[win.start, at] as const, ...mid, ...(last ? [last] : [])]);
  if (pts.length < 2) return undefined;
  const span = sparkEnd(win, pts[pts.length - 1][0]) - win.start;
  return {
    spark: pts.map((p) => p[1]),
    sparkT: pts.map((p) => Math.round(Math.min(1, Math.max(0, (p[0] - win.start) / span)) * 1000) / 1000),
  };
}

/** 대시보드에 넣을 수 있는 그 밖의 trade.xyz 무기한선물. 가격은 이미 받는 시세 목록에서 꺼내고, 24시간 선 차트용 15분봉은 5분에 한 번만 받는다 */
export const EXTRA_COINS = [
  "CL",
  "BRENTOIL",
  "GOLD",
  "SILVER",
  "COPPER",
  "NATGAS",
  "NVDA",
  "TSLA",
  "MU",
  "TSM",
  "SPCX",
  "AAPL",
  "MSFT",
  "GOOGL",
  "AMZN",
  "META",
  "AVGO",
  "VIX",
  "DXY",
  "JPY",
] as const;

type Ctx = { markPx?: string; oraclePx?: string; prevDayPx?: string };

/** 주말 원자재 카드의 기준: CME가 금요일에 닫힐 때의 무기한선물 가격. at = 그 시각, atT = 선 차트 가로축 위치(0~1) */
export type WeekendRef = { close: number; at: number; atT: number };

/** trade.xyz가 아니라 Hyperliquid 기본 거래소에서 받는 무기한선물(대시보드 추가 카드용, 이름 앞에 dex가 붙지 않는다) */
export const MAIN_COINS = ["BTC"] as const;

/** 대시보드에서 15:45 대신 미국 마감 기준으로 볼 trade.xyz 무기한선물(지수·미국 ETF) */
export const US_INDEX_COINS = ["XYZ100", "SP500", "EWY"] as const;

/**
 * 등락률 기준 시각. 토스·업비트 같은 국내 앱이 보여 주는 기준에 맞춘다(2026-11-05).
 * ny = 미국 동부 시각(미국 거래일만), kst = 한국 시각(매일). 16시대 마감은 조기 폐장일이면 13시대로 당긴다.
 * fx = 외환이라 미국 증시 휴장일에도 하루를 센다(평일 전부)
 */
export type RefRule = { tz: "ny" | "kst"; h: number; m: number; label: string; hold?: number; fx?: boolean };
/**
 * hold(분) = 마감·정산 뒤에도 그 전 기준을 유지하는 시간. 미국 지수 선물·CME 상품은 뉴욕 18:00에 다음 거래일이 시작되고,
 * 국내 앱도 그때까지는 그날 하루 등락(전 거래일 마감 대비)을 보여 준다. 마감 직후 바로 기준을 바꾸면
 * 큰 상승일 아침(한국 06~08시)에 하루 상승분이 사라지고 마감 뒤 움직임만 남는다(2026-12-18 SK: 나스닥 100 +3.7%가 −0.5%로 보임)
 */
const US_CLOSE: RefRule = { tz: "ny", h: 16, m: 0, label: "전일 미국 마감 대비", hold: 120 };
export const REF_RULES: Record<string, RefRule> = {
  XYZ100: US_CLOSE,
  SP500: US_CLOSE,
  EWY: US_CLOSE,
  NVDA: US_CLOSE,
  TSLA: US_CLOSE,
  MU: US_CLOSE,
  TSM: US_CLOSE,
  SPCX: US_CLOSE,
  AAPL: US_CLOSE,
  MSFT: US_CLOSE,
  GOOGL: US_CLOSE,
  AMZN: US_CLOSE,
  META: US_CLOSE,
  AVGO: US_CLOSE,
  VIX: { tz: "ny", h: 16, m: 15, label: "전일 미국 마감 대비", hold: 105 },
  // CME 원유 정산 14:30, 금·은 13:30(뉴욕). 브렌트(ICE, 런던 19:30)도 14:30으로 둔다
  // 정산 뒤 기준 유지는 다음 거래일 시작(뉴욕 18:00)까지
  CL: { tz: "ny", h: 14, m: 30, label: "전일 정산 대비", hold: 210 },
  BRENTOIL: { tz: "ny", h: 14, m: 30, label: "전일 정산 대비", hold: 210 },
  GOLD: { tz: "ny", h: 13, m: 30, label: "전일 정산 대비", hold: 270 },
  SILVER: { tz: "ny", h: 13, m: 30, label: "전일 정산 대비", hold: 270 },
  // CME 구리 13:00, 천연가스 14:30(뉴욕)
  COPPER: { tz: "ny", h: 13, m: 0, label: "전일 정산 대비", hold: 300 },
  NATGAS: { tz: "ny", h: 14, m: 30, label: "전일 정산 대비", hold: 210 },
  // 엔/달러는 외환시장 하루 마감(뉴욕 17:00)
  JPY: { tz: "ny", h: 17, m: 0, label: "전일 마감 대비", fx: true },
  DXY: { tz: "ny", h: 17, m: 0, label: "전일 마감 대비", fx: true },
  // 업비트·토스 코인은 매일 09:00(KST) 기준
  BTC: { tz: "kst", h: 9, m: 0, label: "오늘 09:00 대비" },
};

const NY = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit", hour: "numeric", hourCycle: "h23" });
function nyParts(ms: number) {
  const o = Object.fromEntries(NY.formatToParts(ms).map((p) => [p.type, p.value]));
  return { y: Number(o.year), mo: Number(o.month), d: Number(o.day), h: Number(o.hour) };
}

/** 등락률 기준 시각(UTC ms): 마감·정산 뒤 hold분이 지나야 그 마감으로 넘어간다 */
export function lastRefTime(now: number, r: RefRule): number {
  return closeTime(now - (r.hold ?? 0) * MIN, r);
}

/** 지금보다 앞선 가장 최근 마감·정산 시각(UTC ms, hold 없이) */
export function closeTime(now: number, r: RefRule): number {
  for (let back = 0; back < 8; back++) {
    let t: number;
    if (r.tz === "kst") {
      t = kstMidnight(now) - back * DAY + r.h * HOUR + r.m * MIN;
    } else {
      const p = nyParts(now - back * DAY);
      const day = Date.UTC(p.y, p.mo - 1, p.d);
      const wd = new Date(day).getUTCDay();
      if (r.fx ? wd === 0 || wd === 6 : !isUsTradingDay(day)) continue;
      const h = r.h === 16 ? usCloseHour(day) : r.h;
      // 서머타임(UTC−4)이면 h+4시, 아니면 h+5시
      t = Date.UTC(p.y, p.mo - 1, p.d, h + 4, r.m);
      if (nyParts(t).h !== h) t += HOUR;
    }
    if (t <= now) return t;
  }
  return now - DAY;
}

/**
 * 원/달러 등락 기준 시각: 전 거래일 서울 외환시장 주간 종가(15:30 KST). 토스증권 등 국내 앱과 같은 기준(2026-12-14 SK).
 * 그날 09:00(개장)부터 다음 거래일 09:00 전까지는 그 전 거래일 15:30을 쓴다. 국내 휴장일은 건너뛴다
 */
export function fxRefTime(now: number): number {
  let start = kstMidnight(now);
  for (let k = 0; k < 10 && (start + openMinute(start) * MIN > now || !isTradingDay(start)); k++) start -= DAY;
  let ref = start - DAY + 15 * HOUR + 30 * MIN;
  for (let k = 0; k < 10 && !isTradingDay(ref); k++) ref -= DAY;
  return ref;
}

/** KST 날짜(YYYY-MM-DD) */
export const kstIsoDay = (ms: number) => new Date(ms + KST).toISOString().slice(0, 10);

export type FxSlot = "0900" | "1530";

/** 다음 평일 09:00 또는 15:30 KST 시각(Durable Object alarm 예약용, now보다 엄격히 뒤) */
export function nextFxAlarm(now: number): number {
  let day = kstMidnight(now);
  for (let i = 0; i < 8; i++, day += DAY) {
    if (!isWeekday(day)) continue;
    for (const off of [openMinute(day) * MIN, 15 * HOUR + 30 * MIN]) {
      const at = day + off;
      if (at > now) return at;
    }
  }
  return now + DAY;
}

/** 평일 09:00(08:59~09:15) 또는 15:30(15:29~15:45) 스냅샷 구간이면 해당 날짜·슬롯을 돌려준다 */
export function currentFxSlot(now: number): { day: string; slot: FxSlot } | null {
  if (!isWeekday(now)) return null;
  const d = new Date(now + KST);
  const hm = d.getUTCHours() * 60 + d.getUTCMinutes();
  const day = d.toISOString().slice(0, 10);
  const open = openMinute(now);
  if (hm >= open - 1 && hm < open + 15) return { day, slot: "0900" };
  if (hm >= 15 * 60 + 29 && hm < 15 * 60 + 45) return { day, slot: "1530" };
  return null;
}

/** 봉(시작 시각 t, 길이 len) 가운데 at까지 끝난 마지막 봉의 종가 */
export function closeBy(cs: readonly Candle[], at: number, len: number): number | null {
  let v: number | null = null;
  for (const k of cs) if (k.t + len <= at && k.c > 0) v = k.c;
  return v;
}

/** 기준 시각까지 끝난 마지막 15분봉 종가 */
export function refPrice(cs: readonly Candle[], at: number): number | null {
  let v: number | null = null;
  for (const k of cs) if (k.t + 15 * MIN <= at) v = k.c;
  return v;
}

/**
 * 미국 증시가 쉬는 동안(마지막 거래일 마감 뒤 ~ 다음 거래일 0시, 뉴욕)인가. 보통 주말이고, 휴장일도 같다.
 * 국내 앱은 이때 마지막 거래일의 하루 등락을 그대로 보여 준다
 */
export function usWeekend(now: number) {
  const p = nyParts(now);
  const day = Date.UTC(p.y, p.mo - 1, p.d);
  return !isUsTradingDay(day) || (p.h >= usCloseHour(day) && !isUsTradingDay(nextDay(day)));
}

/** 뉴욕 요일 이름("금요일") — 미국 마감 시각을 부를 때 */
export function nyDayName(ms: number) {
  const p = nyParts(ms);
  return `${"일월화수목금토"[new Date(Date.UTC(p.y, p.mo - 1, p.d)).getUTCDay()]}요일`;
}

/** 쉬는 동안의 거래를 부르는 말: 토·일요일과 금요일 마감 뒤는 "주말 거래", 평일 휴장은 "휴장 중 거래" */
export function closedTradeWord(now: number, closeAt: number) {
  const d = nyDayName(now);
  return d === "토요일" || d === "일요일" || (d === "금요일" && nyDayName(closeAt) === d) ? "주말 거래" : "휴장 중 거래";
}

/** 주말·휴장에 마지막 거래일 하루 등락으로 보여 줄 미국 지수·종목 무기한선물 */
export const US_WEEKEND_COINS = ["XYZ100", "SP500", "EWY", "NVDA", "TSLA", "MU", "TSM", "SPCX", "AAPL", "MSFT", "GOOGL", "AMZN", "META", "AVGO", "VIX"] as const;

/** 마지막 미국 마감(close, 보통 금요일)과 그 전 거래일 마감(prev). 주말 거래는 얇은 무기한선물만 움직여 국내 앱(토스 등)은 금요일 하루 등락을 보여 준다 */
export type FridayRef = { close: number; prev: number; at: number };
export function fridayRef(now: number, r: RefRule, cs: readonly Candle[]): FridayRef | null {
  if (!usWeekend(now)) return null;
  const at = closeTime(now, r);
  const close = refPrice(cs, at);
  const prev = refPrice(cs, closeTime(at - MIN, r));
  return close && prev ? { close, prev, at } : null;
}

/** 주말에 금요일 마감 대비로 보여 줄 원자재(WTI·브렌트·금·은) */
export const WEEKEND_COINS = ["CL", "BRENTOIL", "GOLD", "SILVER", "COPPER", "NATGAS"] as const;

/** 그 금요일(KST 자정) 미국 동부 17:00 = CME 원유·금 선물의 주간 마감. 서머타임이면 21:00Z, 아니면 22:00Z */
export function cmeFridayClose(friday: number) {
  const edt = friday + 30 * HOUR; // KST 자정 = 전날 15:00Z → +30시간 = 금요일 21:00Z
  const h = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", hourCycle: "h23" }).format(edt));
  return h === 17 ? edt : edt + HOUR;
}

/**
 * 주말(금요일 CME 마감 뒤 ~ 다음 국내 거래일 09:00)이면 금요일 마감 때 가격. 아니면 null.
 * 금요일이 미국 휴장이면(성탄절 등) 그 전 거래일 마감, 구간이 휴장으로 목요일 전에 시작해도 그 안의 금요일을 찾는다.
 * cs = 15분봉 종가(시작 시각), 마감 시각까지 끝난 마지막 봉을 쓴다.
 */
export function weekendRef(win: NightWindow, now: number, cs: readonly Candle[], span: number): WeekendRef | null {
  let day = kstMidnight(win.start);
  while (kstWeekday(day) !== 5 && day < win.end) day += DAY;
  if (day >= win.end) return null;
  // day + 9시간 = 그 KST 날짜의 UTC 자정(뉴욕 달력 날짜로 쓴다)
  while (!isUsTradingDay(day + KST)) day -= DAY;
  const at = cmeFridayClose(day);
  if (now < at || now >= win.end) return null;
  let close: number | undefined;
  for (const k of cs) if (k.t + 15 * MIN <= at) close = k.c;
  if (!close) return null;
  return { close, at, atT: Math.round(Math.min(1, Math.max(0, (at - win.start) / span)) * 1000) / 1000 };
}

/** 무기한선물 지금 가격(표시 가격 → 오라클 순) */
export function markOf(ctx: Ctx | undefined) {
  const v = Number(ctx?.markPx ?? ctx?.oraclePx);
  return Number.isFinite(v) && v > 0 ? v : null;
}

/** 기준가 방식에 쓰는 원천 자료 */
export type FairInput = {
  /** 지금 KR200 기준가 */
  oracle: number | null;
  /** 지금 KR200 프리미엄(아직 정산되지 않은 지금 시간에 쓴다) */
  premium: number | null;
  /** 지난 시간들의 KR200 평균 프리미엄 */
  prem: Premium[];
  /** 그날 KRX 코스피200 선물 주간 종가(받았을 때) */
  close: number | null;
  /** 그날 KRX 코스피200 현물 종가(받았을 때 — 선물 종가 ÷ 현물 종가로 실측 베이시스 계산) */
  spotClose?: number | null;
};

/**
 * 원천 응답으로 화면 자료를 만든다. 지금 값을 맨 끝 점으로 붙인다.
 * fair가 있으면 기준가 방식, 없거나 쓸 수 없으면 15:45 체결가 방식.
 */
export function assemble(
  now: number,
  win: NightWindow,
  candles: Record<string, Candle[]>,
  marks: Record<string, number | null>,
  step = MIN,
  fair?: FairInput,
): NightData | null {
  const close = nightClose(win);
  const factor = basisFactor(win.start, fair?.close, fair?.spotClose);
  // 장중(구간이 끝난 뒤)에는 추정선을 지금까지 잇는다
  const until = win.live ? win.end : now;
  const f = fair ? buildFair(candles.EWY ?? [], candles.KR200 ?? [], win, premiumAt(fair.prem, fair.premium), factor, step, until) : null;
  let points: NightPoint[];
  let base: number;
  let baseKind: NightData["baseKind"] = "est";
  let live: number | null = null;
  if (f && fair) {
    points = f.points;
    // 주간 종가는 15:45 추정값과 3% 넘게 다르면(다른 월물·잘못 받은 값) 쓰지 않는다
    const c = fair.close;
    if (c != null && c > 0 && Math.abs(c / f.level0 - 1) < 0.03) [base, baseKind] = [c, "close"];
    else base = f.level0;
    if ((win.live && now <= close) || !win.live) live = fair.oracle ? round2(fair.oracle * factor) : null;
    else if (win.live && marks.EWY && marks.KR200) live = round2(f.anchor.v * Math.sqrt((marks.EWY / f.anchor.e) * (marks.KR200 / f.anchor.k)));
  } else {
    const s = buildSeries(candles.EWY ?? [], candles.KR200 ?? [], win, step);
    if (!s) return null;
    points = s.points;
    base = s.base;
    if (win.live && marks.EWY) {
      const kNow = marks.KR200 ?? [...points].reverse().find((p) => p[2] != null)?.[2] ?? s.base;
      live = blend(s.base, s.baseEwy, marks.EWY, kNow);
    }
  }
  if (live != null) {
    const last = points[points.length - 1];
    if (now - last[0] < step) points[points.length - 1] = [last[0], live, marks.KR200 ?? null];
    else points.push([now, live, marks.KR200 ?? null]);
  }
  const ests = points.map((p) => p[1]);
  const est = ests[ests.length - 1];
  const krw = marks.KRW ?? null;
  const inputs: NightInput[] = INPUTS.map((i) => {
    const price = marks[i.coin] ?? null;
    const cs = candles[i.coin] ?? [];
    // 15:45 전 체결이 없으면 그 뒤 첫 체결을 기준으로 삼는다
    const at = priceAt(cs, win.start)?.c ?? cs.find((k) => k.t + step > win.start)?.c;
    const chg = price != null && at ? round2((price / at - 1) * 100) : null;
    // 장중(구간이 끝난 뒤)에도 지금 가격까지 잇는다. 아직 끝나지 않은 봉은 빼고 끝에 지금 가격을 붙인다
    const mid = cs.filter((k) => k.t + step > win.start && k.t + step <= now).map((k) => [k.t + step, k.c] as const);
    const s = at ? windowSpark(win, at, mid, price != null ? [now, price] : null) : undefined;
    return {
      coin: i.coin,
      label: i.label,
      price: price ?? NaN,
      chg,
      ...("krw" in i && i.krw && price != null && krw ? { krw: Math.round(price * krw) } : {}),
      ...(s ? s : {}),
    };
  }).filter((i) => Number.isFinite(i.price));
  return {
    window: win,
    method: f ? "fair" : "blend",
    base,
    baseKind,
    est,
    chg: round2(est - base),
    chgPct: round2((est / base - 1) * 100),
    high: Math.max(...ests),
    low: Math.min(...ests),
    kr200: marks.KR200 ?? null,
    nightClose: close,
    at0600: valueAt(points, close),
    // 장중: 09:00(구간 끝)의 추정값 — 오늘 시가와 견주는 값(추정 적중 기록도 이 값을 쓴다)
    ...(win.live ? {} : { at0900: valueAt(points, win.end) }),
    ...(f ? { factor: Math.round(factor * 1e6) / 1e6 } : {}),
    points,
    inputs,
    updated: now,
  };
}

/** 봉 간격: 1분봉은 한 번에 5,000개까지라 주말을 낀 구간은 5분봉으로 받는다 */
export function stepFor(win: NightWindow, now: number) {
  return (Math.min(now, win.end) - win.start) / MIN > 4800 ? 5 * MIN : MIN;
}

/** 미국 정규장 개장(뉴욕 09:30) 시각. 구간 안에 있으면 돌려준다(서머타임 자동 반영). */
export function usOpenIn(win: NightWindow): number | null {
  const fmt = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  for (let day = Math.floor(win.start / DAY) * DAY; day < win.end; day += DAY) {
    // UTC 13:30(서머타임) 또는 14:30(표준시) 중 뉴욕 09:30인 것
    for (const h of [13.5, 14.5]) {
      const t = day + h * 3600_000;
      if (t > win.start && t < win.end && fmt.format(t) === "09:30") return t;
    }
  }
  return null;
}

/**
 * 차트 가로 눈금. 글자가 겹치지 않게 1·2·3·6·12·24시간 중 px 간격이 gap 이상인 가장 촘촘한 간격으로,
 * KST 정시에 맞춘다. 하루를 넘는 축에서 자정은 요일로 쓴다.
 */
export function timeTicks(x0: number, x1: number, width: number, gap = 44) {
  const H = 3600_000;
  const per = width / ((x1 - x0) / H);
  const step = ([1, 2, 3, 6, 12, 24].find((h) => h * per >= gap) ?? 24) * H;
  const out: { at: number; label: string }[] = [];
  for (let k = Math.ceil((x0 + KST) / step) * step - KST; k < x1; k += step) {
    const d = new Date(k + KST);
    const label = x1 - x0 > DAY && d.getUTCHours() === 0 && d.getUTCMinutes() === 0 ? "일월화수목금토"[d.getUTCDay()] : hhmm(k);
    out.push({ at: k, label });
  }
  return out;
}

/** 시각을 KST HH:MM으로 */
export function hhmm(ms: number) {
  const d = new Date(ms + KST);
  return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
}
