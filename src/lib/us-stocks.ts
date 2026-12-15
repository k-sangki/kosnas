import list from "@/data/us-stocks.json";
import holdersRaw from "@/data/us-holders.json";
import { INVESTORS, quarter, sharePct, type Investor } from "./investors13f";

/**
 * 미국 개별 종목 페이지(/live/{slug})와 미장 '종목' 탭.
 * 13F를 거꾸로 찾아 종목마다 어떤 기관이 얼마나 가졌는지 보여 준다(collector/us_holders.py, 2026-12-15 SK).
 * 시세는 차트 없이 지금 가격·등락률만(/api/us-stocks).
 */
export type UsStock = {
  ticker: string;
  slug: string;
  ko: string;
  full: string;
  adr?: boolean;
  logo?: boolean;
  /** 13F 기준일 뒤에 상장한 종목의 상장일(YYYY-MM-DD) — 첫 13F가 나오기 전까지 보유 자료가 없다 */
  listed?: string;
  /** 시총 정렬용 주식 수(클래스 합계·예탁증서 환산, 10-Q 표지 등에서). 없으면 13F 수집기의 상장주식수 */
  shares?: number;
};

/** 회사 로고(public/logos, nvstly/icons에서 받아 배경을 입힘). 없으면 null — 첫 글자 동그라미로 */
export const logoOf = (s: Pick<UsStock, "ticker" | "logo">) => (s.logo === false ? null : `/logos/${s.ticker}.png`);

export type Holder = {
  cik: number;
  name: string;
  /** 분기 말 평가액(달러) */
  value: number;
  shares: number;
  /** 그 기관 13F 신고 총액 안에서의 비중(%) */
  weight: number | null;
  /** 회사 상장주식수 대비(%) */
  pct: number | null;
};

export type StockHolders = {
  holders: number;
  value: number;
  shares: number;
  pct: number | null;
  /** 분기 말 주당 금액(13F 평가액 ÷ 주식 수의 중앙값) */
  price: number;
  shares_out: number | null;
  shares_out_at: string | null;
  top: Holder[];
};

type HoldersData = { updated: string; source: string; filed_to: string | null; period: string; stocks: Record<string, StockHolders> };

export const US_STOCKS: UsStock[] = list;
const DATA = holdersRaw as HoldersData;
export const HOLDERS_PERIOD = DATA.period;
export const HOLDERS_FILED_TO = DATA.filed_to;
export const HOLDERS_UPDATED = DATA.updated;

/** 이름 + 은/는(마지막 글자 받침으로) */
export function topic(name: string) {
  const c = name.charCodeAt(name.length - 1);
  const batchim = c >= 0xac00 && c <= 0xd7a3 ? (c - 0xac00) % 28 !== 0 : /[LMN]$/i.test(name);
  return name + (batchim ? "은" : "는");
}

export const ymdKo = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return `${y}년 ${m}월 ${d}일`;
};

/** 시총 계산용 주식 수(가격과 같은 단위) */
export const capShares = (s: UsStock) => s.shares ?? holdersOf(s.ticker)?.shares_out ?? null;

export const findUsStock = (slug: string) => US_STOCKS.find((s) => s.slug === slug);
export const holdersOf = (ticker: string): StockHolders | null => DATA.stocks[ticker] ?? null;

/** 지금 13F 묶음(분기 말)보다 늦게 상장해 아직 보유 신고가 없는 종목이면, 첫 신고 기준 분기와 공개 시기 */
export function firstFiling(s: Pick<UsStock, "listed">): { quarter: string; open: string } | null {
  if (!s.listed || s.listed <= HOLDERS_PERIOD) return null;
  const [y, m] = s.listed.split("-").map(Number);
  const qm = Math.ceil(m / 3) * 3; // 상장한 분기의 마지막 달
  const end = `${y}-${String(qm).padStart(2, "0")}-${qm === 6 || qm === 9 ? "30" : "31"}`;
  // 분기 끝 뒤 45일 안에 신고 → 두 달 뒤 중순에 한꺼번에 공개
  const om = qm + 2 > 12 ? qm + 2 - 12 : qm + 2;
  const oy = qm + 2 > 12 ? y + 1 : y;
  return { quarter: quarter(end), open: `${oy}년 ${om}월 중순` };
}

/** 유명 투자자 15명 가운데 이 종목을 가진 사람(비중 큰 순). 같은 사람이 여러 줄(클래스)이면 합친다 */
export type FamousHolder = {
  inv: Investor;
  value: number;
  shares: number;
  weight: number;
  change: "new" | "add" | "reduce" | "same" | null;
  /** 전 분기 대비 주식 수 변화(%) */
  delta: number | null;
  /** 회사 상장주식수 대비(%) — 예탁증서·여러 클래스 회사는 null */
  pct: number | null;
};
export function famousHolders(ticker: string): FamousHolder[] {
  const out: FamousHolder[] = [];
  const so = holdersOf(ticker)?.shares_out ?? null;
  for (const inv of INVESTORS) {
    const hs = inv.holdings.filter((h) => h.ticker === ticker && !h.put_call && !h.prn);
    if (!hs.length) continue;
    const h = hs.reduce((a, b) => (b.value > a.value ? b : a));
    out.push({
      inv,
      value: hs.reduce((s, x) => s + x.value, 0),
      shares: hs.reduce((s, x) => s + x.shares, 0),
      weight: hs.reduce((s, x) => s + (x.weight ?? 0), 0),
      change: h.change ?? null,
      delta: sharePct(h),
      pct: null,
    });
    const f = out[out.length - 1];
    f.pct = so ? (f.shares / so) * 100 : null;
  }
  return out.sort((a, b) => b.weight - a.weight);
}

/** 유명 투자자 합계: 몇 명이 얼마어치, 회사 지분 몇 % */
export function famousTotal(ticker: string) {
  const f = famousHolders(ticker);
  const so = holdersOf(ticker)?.shares_out ?? null;
  const shares = f.reduce((s, x) => s + x.shares, 0);
  return { count: f.length, value: f.reduce((s, x) => s + x.value, 0), pct: so && f.length ? (shares / so) * 100 : null };
}

/** 지분율 표시: 작은 값도 0으로 보이지 않게 */
export function pctText(v: number): string {
  if (v >= 10) return `${v.toFixed(1)}%`;
  if (v >= 0.01) return `${v.toFixed(2)}%`;
  if (v >= 0.001) return `${v.toFixed(3)}%`;
  return "0.001% 미만";
}

/** CIK → 유명 투자자(기관 목록에서 표시) */
export const famousByCik = new Map(INVESTORS.map((i) => [i.cik, i]));

/** 자주 나오는 기관의 한국어 이름. 없으면 신고 이름 그대로 */
const KO_FIRMS: [RegExp, string][] = [
  [/^vanguard/i, "뱅가드"],
  [/^blackrock/i, "블랙록"],
  [/^state street/i, "스테이트 스트리트"],
  [/^fmr llc/i, "피델리티(FMR)"],
  [/^geode capital/i, "지오드 캐피털"],
  [/^invesco/i, "인베스코"],
  [/^jpmorgan/i, "JP모건"],
  [/^morgan stanley/i, "모건 스탠리"],
  [/^goldman sachs/i, "골드만삭스"],
  [/^capital world investors/i, "캐피털 그룹(월드)"],
  [/^capital international investors/i, "캐피털 그룹(인터내셔널)"],
  [/^capital research global investors/i, "캐피털 그룹(리서치 글로벌)"],
  [/^price t rowe|^t\. rowe/i, "T. 로우 프라이스"],
  [/^northern trust/i, "노던 트러스트"],
  [/^bank of america/i, "뱅크오브아메리카"],
  [/^ubs /i, "UBS"],
  [/^charles schwab/i, "찰스 슈왑"],
  [/^amundi/i, "아문디"],
  [/^legal & general/i, "리걸 앤드 제너럴"],
  [/^norges bank/i, "노르웨이 중앙은행(국부펀드)"],
  [/^primecap/i, "프라임캡"],
  [/^wellington/i, "웰링턴"],
  [/^jane street/i, "제인 스트리트"],
  [/^citadel/i, "시타델"],
  [/^susquehanna/i, "서스케하나"],
  [/^renaissance/i, "르네상스 테크놀로지"],
  [/^dimensional/i, "디멘셔널"],
  [/^wells fargo/i, "웰스파고"],
  [/^royal bank of canada/i, "캐나다왕립은행(RBC)"],
  [/^bank of new york mellon/i, "BNY 멜론"],
  [/^franklin resources/i, "프랭클린 템플턴"],
  [/^ameriprise/i, "아메리프라이즈"],
  [/^nuveen/i, "누빈"],
  [/^massachusetts financial/i, "MFS"],
  [/^coatue/i, "코튜"],
  [/^baillie gifford/i, "베일리 기퍼드"],
  [/^berkshire hathaway/i, "버크셔 해서웨이"],
  [/^ark investment/i, "ARK 인베스트"],
  [/^pnc financial/i, "PNC 파이낸셜"],
  [/^lilly endowment/i, "릴리 재단"],
];
export function firmName(name: string): { ko: string | null; en: string } {
  const en = name.replace(/\s*\/[A-Z]{2}\/?\s*$/, "").trim();
  const hit = KO_FIRMS.find(([re]) => re.test(en));
  return { ko: hit ? hit[1] : null, en };
}

/** 달러 금액을 조·억·만 단위로 */
export function usdBig(v: number): string {
  if (v < 0) return `-${usdBig(-v)}`;
  if (v >= 1e12) return `${(v / 1e12).toFixed(2)}조 달러`;
  if (v >= 1e8) {
    const e = v / 1e8;
    return `${e >= 100 ? Math.round(e).toLocaleString() : e.toFixed(1)}억 달러`;
  }
  return `${Math.round(v / 1e4).toLocaleString()}만 달러`;
}

/** 주식 수를 억·만 주로 */
export function sharesText(v: number): string {
  if (v >= 1e8) return `${(v / 1e8).toFixed(v >= 1e9 ? 1 : 2)}억 주`;
  if (v >= 1e4) return `${Math.round(v / 1e4).toLocaleString()}만 주`;
  return `${Math.round(v).toLocaleString()}주`;
}

export const periodLabel = () => quarter(HOLDERS_PERIOD);

/** 검색 결과 설명·첫 문단에 쓰는 한 줄 요약 */
export function holdersSummary(s: UsStock): string {
  const h = holdersOf(s.ticker);
  const ff = firstFiling(s);
  if (ff) return `${s.full}(${s.ticker})${topic(s.ko).slice(s.ko.length)} ${ymdKo(s.listed!)}에 상장해 아직 13F 보유 신고가 없습니다. 첫 신고(${ff.quarter} 말 기준)는 ${ff.open}에 공개됩니다.`;
  if (!h) return `${s.full}(${s.ticker})를 13F로 신고한 기관 자료를 아직 받지 못했습니다.`;
  const top = h.top.slice(0, 3).map((t) => firmName(t.name).ko ?? firmName(t.name).en);
  const own = h.pct != null ? `(상장주식의 ${h.pct.toFixed(1)}%)` : "";
  return `${periodLabel()} 말 기준 기관 ${h.holders.toLocaleString()}곳이 ${s.ko} 주식 ${usdBig(h.value)}어치${own}를 13F로 신고했습니다. 가장 많이 가진 곳은 ${top.join("·")}입니다.`;
}
