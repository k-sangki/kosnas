/**
 * 첫 화면 '오늘의 한 표': 다음 장 코스피가 오를지 내릴지 한 번 누르는 투표.
 *
 * 회차는 국내 거래일 D 하나다. 직전 거래일 15:45부터 D 09:00까지 받고, D 15:45에 판정한다.
 * 판정은 코스피200 무기한선물(trade.xyz KR200)의 D 15:45 가격과 직전 거래일 15:45 가격 비교다
 * (코스피 지수 시세는 상업 이용 원천이 없다). 매수·매도 권유가 아니라 참여형 놀이다.
 */

const KST = 9 * 3600_000;
const MIN = 60_000;
const DAY = 86_400_000;

/** 판정을 미룰 여유: 15:45 봉이 원천에 확정될 시간 */
export const SETTLE_DELAY = 5 * MIN;
/** 이보다 작게 움직이면 보합으로 보고 적중을 세지 않는다(%) */
export const FLAT_PCT = 0.02;
/** 같은 IP(그날 해시)에서 한 회차에 받을 표 수 */
export const PER_TAG = 3;

/**
 * 평일 휴장일(KRX). 해마다 거래소 공지로 확인해 덧붙인다.
 * 여기 없는 휴장일이 있으면 그 회차는 판정 가격이 거의 안 움직여 대개 보합으로 끝난다.
 */
export const HOLIDAYS = new Set([
  "2026-12-25",
  "2026-12-31",
  "2027-01-01",
  "2027-02-08",
  "2027-02-09",
  "2027-03-01",
  "2027-05-05",
  "2027-05-13",
  "2027-08-16",
  "2027-09-14",
  "2027-09-15",
  "2027-09-16",
  "2027-10-04",
  "2027-10-11",
  "2027-12-27",
  "2027-12-31",
]);

/**
 * 정규장을 늦게 여는 날(KST 날짜 → 개장 시각, 자정부터 분). 그 밖의 거래일은 09:00.
 * 새해 첫 거래일은 보통 10:00 개장(거래소 공지, 해마다 덧붙인다). 외환시장·파생(1시간 늦음)도 같은 날 늦게 연다.
 */
export const LATE_OPEN: Record<string, number> = {
  "2027-01-04": 10 * 60,
};

/** KST 날짜 YYYY-MM-DD */
export function kstDate(ms: number) {
  return new Date(ms + KST).toISOString().slice(0, 10);
}

/** KST 그날 00:00 (UTC ms) */
function midnight(ms: number) {
  return Math.floor((ms + KST) / DAY) * DAY - KST;
}

/** 그날(ms가 속한 KST 날짜) 정규장 개장 시각, 자정부터 분 */
export function openMinute(ms: number) {
  return LATE_OPEN[kstDate(ms)] ?? 9 * 60;
}

export function isTradingDay(ms: number) {
  const wd = new Date(ms + KST).getUTCDay();
  return wd >= 1 && wd <= 5 && !HOLIDAYS.has(kstDate(ms));
}

const at = (day: number, h: number, m: number) => day + (h * 60 + m) * MIN;

export type Round = {
  /** 회차 거래일 YYYY-MM-DD */
  target: string;
  /** 비교 기준: 직전 거래일 15:45 */
  start: number;
  /** 투표 마감: D 개장(보통 09:00, 새해 첫 거래일은 10:00) */
  closes: number;
  /** 판정 시각: D 15:45 */
  end: number;
};

function roundOf(day: number): Round {
  let prev = day - DAY;
  while (!isTradingDay(prev)) prev -= DAY;
  return { target: kstDate(day), start: at(prev, 15, 45), closes: at(day, 0, openMinute(day)), end: at(day, 15, 45) };
}

/** 지금의 회차: 판정(15:45)이 아직 오지 않은 가장 가까운 거래일 */
export function currentRound(now: number): Round {
  let day = midnight(now);
  for (let i = 0; i < 30; i++, day += DAY) {
    if (isTradingDay(day) && at(day, 15, 45) > now) return roundOf(day);
  }
  throw new Error("다음 거래일을 찾지 못했다");
}

/** YYYY-MM-DD 회차의 시각들 */
export function roundFor(target: string): Round {
  return roundOf(Date.parse(`${target}T00:00:00+09:00`));
}

export type Side = "up" | "down";

/** 등락률(%)로 결과 방향. 보합이면 null */
export function outcome(pct: number | null): Side | null {
  if (pct == null || Math.abs(pct) < FLAT_PCT) return null;
  return pct > 0 ? "up" : "down";
}

/** 다수 쪽. 같으면 null */
export function majority(up: number, down: number): Side | null {
  return up === down ? null : up > down ? "up" : "down";
}

/** 15:45에 끝난 봉의 종가: 시작 시각이 기준 15분 전 이하인 봉 중 마지막 */
export function closeAt(candles: { t: number; c: number }[], when: number, span = 15 * MIN) {
  let hit: number | null = null;
  for (const k of [...candles].sort((a, b) => a.t - b.t)) {
    if (k.t <= when - span) hit = k.c;
    else break;
  }
  return hit;
}

export type PastRound = { target: string; up: number; down: number; pct: number | null };

/** 장중(09:00~15:45) 지금 가격이면 어느 쪽인지. 숫자는 싣지 않는다 */
export type Live = Side | "flat" | null;

export type PollState = {
  round: { target: string; open: boolean; closes: number; end: number; up: number; down: number; mine: Side | null; live?: Live };
  /** 판정이 끝난 회차, 최근 것부터 */
  past: PastRound[];
};

/** 다수 적중: 보합·동률은 빼고 센다 */
export function hitRate(past: PastRound[]) {
  let n = 0;
  let hit = 0;
  for (const r of past) {
    const o = outcome(r.pct);
    const m = majority(r.up, r.down);
    if (!o || !m) continue;
    n++;
    if (o === m) hit++;
  }
  return { n, hit };
}

/** 지금까지 가격으로 본 방향: 판정과 같은 보합 문턱 */
export function liveSide(pct: number | null): Live {
  if (pct == null) return null;
  return outcome(pct) ?? "flat";
}

/** 내 연속 적중: 최근 회차부터, 내가 누르지 않은 회차와 보합은 건너뛰고 첫 빗나감에서 멈춘다 */
export function myStreak(past: PastRound[], mine: Record<string, Side>) {
  let n = 0;
  for (const p of past) {
    const o = outcome(p.pct);
    const m = mine[p.target];
    if (!o || !m) continue;
    if (m !== o) break;
    n++;
  }
  return n;
}

export function isSide(v: unknown): v is Side {
  return v === "up" || v === "down";
}

/** 브라우저마다 만드는 익명 투표자 번호 형식 */
export function isVoter(v: unknown): v is string {
  return typeof v === "string" && /^[a-z0-9-]{8,64}$/.test(v);
}

/**
 * 끝난 회차의 내 결과 한 줄 재료. 내가 누르지 않았거나 보합이면 null.
 * crowdPct: 그 회차에 맞힌 쪽을 누른 사람의 비율(%), minority: 다수 반대편을 골라 맞힘
 */
export function verdict(p: PastRound, mine: Side | undefined) {
  const o = outcome(p.pct);
  if (!o || !mine) return null;
  const total = p.up + p.down;
  const right = o === "up" ? p.up : p.down;
  const crowdPct = total ? Math.round((right / total) * 100) : 0;
  const hit = mine === o;
  const m = majority(p.up, p.down);
  return {
    hit,
    crowdPct,
    minority: hit && m != null && m !== mine,
  };
}

/** 워들식 월간 기록 한 칸: 🟩 적중, 🟥 빗나감, ⬜ 보합·판정 못 함 */
export type Mark = "🟩" | "🟥" | "⬜";

/** 그 달(YYYY-MM)에 내가 누른 끝난 회차를 날짜순으로 */
export function monthMarks(past: PastRound[], mine: Record<string, Side>, month: string) {
  return past
    .filter((p) => p.target.startsWith(month) && mine[p.target])
    .sort((a, b) => (a.target < b.target ? -1 : 1))
    .map((p) => {
      const o = outcome(p.pct);
      const mark: Mark = !o ? "⬜" : mine[p.target] === o ? "🟩" : "🟥";
      return { target: p.target, mark };
    });
}

/** 공유 문구: "코스나스 오늘의 한 표 11월 🟩🟩🟥🟩 3/4" */
export function shareText(month: string, marks: { mark: Mark }[], streak: number) {
  const hit = marks.filter((m) => m.mark === "🟩").length;
  const done = marks.filter((m) => m.mark !== "⬜").length;
  const line = marks.map((m) => m.mark).join("");
  return `코스나스 오늘의 한 표 ${Number(month.slice(5, 7))}월 ${hit}/${done}${streak >= 2 ? ` 🔥${streak}연속` : ""}\n${line}`;
}

/**
 * 쏠린 날의 다수 적중: 한쪽이 lean% 이상 몰린(참여 minVotes명 이상) 끝난 회차에서 다수가 맞힌 횟수.
 * '개미 지표' 같은 재미용 집계로만 쓴다.
 */
export function leanRate(past: PastRound[], lean = 80, minVotes = 10) {
  let n = 0;
  let hit = 0;
  for (const r of past) {
    const total = r.up + r.down;
    const o = outcome(r.pct);
    const m = majority(r.up, r.down);
    if (!o || !m || total < minVotes) continue;
    if ((Math.max(r.up, r.down) / total) * 100 < lean) continue;
    n++;
    if (m === o) hit++;
  }
  return { n, hit };
}
