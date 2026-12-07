/** 공포·탐욕 지수 추정(collector/fear_greed.py) 한 줄 요약 */
export type FgSummary = {
  date: string;
  /** 미국 장중(마감 전) 값 */
  live?: boolean;
  score: number;
  prev: number;
  week: number;
  month: number;
  parts: Record<string, number | null>;
  hist: number[];
};

export type FgBand = {
  name: string;
  from: number;
  to: number;
  tone: "xf" | "f" | "n" | "g" | "xg";
};

/** 구간은 CNN과 같다: 0~24 극단적 공포, 25~44 공포, 45~55 중립, 56~75 탐욕, 76~100 극단적 탐욕 */
export const BANDS: FgBand[] = [
  { name: "극단적 공포", from: 0, to: 25, tone: "xf" },
  { name: "공포", from: 25, to: 45, tone: "f" },
  { name: "중립", from: 45, to: 55, tone: "n" },
  { name: "탐욕", from: 55, to: 75, tone: "g" },
  { name: "극단적 탐욕", from: 75, to: 100, tone: "xg" },
];

export function bandOf(v: number): FgBand {
  if (v < 25) return BANDS[0];
  if (v < 45) return BANDS[1];
  if (v <= 55) return BANDS[2];
  if (v <= 75) return BANDS[3];
  return BANDS[4];
}

/**
 * 공포·탐욕 추정 계기판(과 설명 글)을 보일지. 2026-12-07 SK: 원천 정리로 다시 짠 계산이 CNN·MacroMicro 값과 크게 달라
 * 잠시 내린다 — 원천 문제 없이 비슷하게 맞출 방법을 찾으면 true로(갱신 작업 collect-fear-greed도 함께 다시 켤 것).
 */
export const FEAR_GREED_VISIBLE = false;

/**
 * 국장 FOMO 지수 추정을 화면에 보일지. 2026-12-02 SK: 계산은 매일 돌리고 화면(계기판·설명 글)은 준비만 해 둔다 — 공개할 때 true로.
 */
export const FOMO_VISIBLE = false;

/** 국장 FOMO 지수 추정(collector/fomo.py). 공포·탐욕과 같은 칸, 이름만 다르다 */
export type FomoSummary = Omit<FgSummary, "live"> & { gate: number };

const FOMO_NAMES = ["팝콘", "솔깃", "들썩", "복통", "벼거"];

export function fomoBandName(v: number): string {
  return FOMO_NAMES[BANDS.indexOf(bandOf(v))];
}

/** FOMO 항목 이름(화면 표시 순서) */
export const FOMO_PARTS: [string, string][] = [
  ["streak", "단기 추격"],
  ["vel", "거래대금"],
  ["crowd", "레버리지"],
  ["skew", "급등 확산"],
];
