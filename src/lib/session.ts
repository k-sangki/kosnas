/**
 * 탭 이름과 미국 정규장 시각 계산.
 * 미국 개장은 서머타임이면 KST 22:30, 표준시면 23:30이다. 휴장일은 건너뛰고 조기 폐장일은 13:00에 닫는다(us-days.ts).
 */
import { isUsTradingDay, usCloseHour } from "./us-days";

export type Tab = "kr" | "night" | "us";

const MIN = 60_000;
const DAY = 86_400_000;

const NY = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  weekday: "short",
  hourCycle: "h23",
});

/** 뉴욕 현지 날짜·시각·요일 */
export function nyParts(ms: number) {
  const p = Object.fromEntries(NY.formatToParts(ms).map((x) => [x.type, x.value]));
  return {
    y: Number(p.year),
    m: Number(p.month),
    d: Number(p.day),
    min: Number(p.hour) * 60 + Number(p.minute),
    weekday: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday),
  };
}

/** 뉴욕 현지 y-m-d hh:mm 의 UTC ms (EDT·EST 중 맞는 쪽) */
export function nyTime(y: number, m: number, d: number, min: number) {
  for (const off of [4, 5]) {
    const t = Date.UTC(y, m - 1, d, off, 0) + min * MIN;
    const p = nyParts(t);
    if (p.d === d && p.min === min) return t;
  }
  return Date.UTC(y, m - 1, d, 5, 0) + min * MIN;
}

const OPEN = 9 * 60 + 30;

export type UsSession = {
  /** 직전 거래일 마감(보통 16:00, 등락 기준) */
  prevClose: number;
  /** 정규장 09:30 */
  open: number;
  /** 정규장 마감(보통 16:00) */
  close: number;
  /** 지금 정규장 중인가 */
  live: boolean;
};

/** 지금 보여 줄 미국 정규장: 열려 있으면 오늘, 아니면 가장 최근에 열린 장 */
export function usSession(now: number): UsSession {
  for (let back = 0; back < 10; back++) {
    const p = nyParts(now - back * DAY);
    const day = Date.UTC(p.y, p.m - 1, p.d);
    if (!isUsTradingDay(day)) continue;
    const open = nyTime(p.y, p.m, p.d, OPEN);
    if (open > now) continue;
    const close = nyTime(p.y, p.m, p.d, usCloseHour(day) * 60);
    let prev = 0;
    for (let k = 1; k < 10; k++) {
      const q = nyParts(open - k * DAY);
      const before = Date.UTC(q.y, q.m - 1, q.d);
      if (!isUsTradingDay(before)) continue;
      prev = nyTime(q.y, q.m, q.d, usCloseHour(before) * 60);
      break;
    }
    return { prevClose: prev, open, close, live: now < close };
  }
  throw new Error("미국 정규장을 찾지 못했다");
}

export const TAB_NAME: Record<Tab, string> = { kr: "국장", night: "대시보드", us: "미장" };
