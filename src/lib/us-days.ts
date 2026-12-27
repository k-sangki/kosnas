/**
 * 미국 증시 휴장일·조기 폐장일(뉴욕 날짜). NYSE가 공지한 2026~2027 달력이며, 해마다 공지를 보고 덧붙인다.
 * https://www.nyse.com/trade/hours-calendars
 */
const DAY = 86_400_000;

export const US_HOLIDAYS = new Set([
  "2026-11-26",
  "2026-12-25",
  "2027-01-01",
  "2027-01-18",
  "2027-02-15",
  "2027-03-26",
  "2027-05-31",
  "2027-06-18",
  "2027-07-05",
  "2027-09-06",
  "2027-11-25",
  "2027-12-24",
]);

/** 13:00(뉴욕)에 닫는 날 */
export const US_EARLY_CLOSE = new Set(["2026-11-27", "2026-12-24", "2027-11-26"]);

/** 뉴욕 달력 날짜를 UTC 자정(ms)으로 나타낸 값에서 날짜 문자열 */
const iso = (day: number) => new Date(day).toISOString().slice(0, 10);

/** 그날 미국 정규장이 열리나. day = Date.UTC(뉴욕 연, 월, 일) */
export function isUsTradingDay(day: number) {
  const wd = new Date(day).getUTCDay();
  return wd >= 1 && wd <= 5 && !US_HOLIDAYS.has(iso(day));
}

/** 그날 정규장이 닫는 시(뉴욕): 보통 16, 조기 폐장일 13 */
export const usCloseHour = (day: number) => (US_EARLY_CLOSE.has(iso(day)) ? 13 : 16);

export const nextDay = (day: number) => day + DAY;
