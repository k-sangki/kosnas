import type { Metadata } from "next";
import { earnStats, eokText, opChange, pct, revYoY, type Quarter } from "@/lib/earnings";
import { pageMeta } from "@/lib/seo";

/** 실적 순위 페이지(/kr/sector/{id}/{op|rev|growth|net}, /kr/theme/{id}/…). 최대 50위까지 */
export const RANK_MAX = 50;
export const RANK_LABEL = { op: "영업이익", rev: "매출", growth: "매출 증가율", net: "순이익" } as const;
export type RankKey = keyof typeof RANK_LABEL;

/** 금융은 매출을 비교하지 않으므로 순이익 순위로 대신한다 */
export const rankKeys = (plain = false): RankKey[] => (plain ? ["op", "net"] : ["op", "rev", "growth"]);

export interface RankRow {
  code: string;
  name: string;
  note: string;
  text: string | null;
  /** 막대 길이용 값 */
  v: number;
  /** 값 아래 꼬리표(전년 대비) 또는 전년 매출 → 올해 매출 */
  sub: string | null;
  q: Quarter[];
}

export function rankRows(stocks: { code: string; name: string; note: string; q: Quarter[] }[], period: string, key: RankKey, minRev = 0): RankRow[] {
  const st = earnStats(stocks, period, minRev, RANK_MAX);
  const list = { op: st.byOp, rev: st.byRev, growth: st.byGrowth, net: st.byNet }[key];
  return list.map(({ s, q, g }) => ({
    code: s.code,
    name: s.name,
    note: s.note,
    q: s.q,
    v: (key === "growth" ? g : q[key]) ?? 0,
    text: key === "growth" ? pct(g) : eokText(q[key]),
    sub: key === "op" ? opChange(q) : key === "rev" ? pct(revYoY(q)) : key === "growth" ? `${eokText(q.rev0)} → ${eokText(q.rev)}` : null,
  }));
}

/** 본 페이지의 순위를 길게 편 화면이라 검색에는 본 페이지만 올린다(noindex, 사이트맵 제외) */
export function rankMeta(name: string, key: RankKey, path: string, period: string): Metadata {
  return {
    ...pageMeta({
      title: `${name} ${RANK_LABEL[key]} 순위`,
      description: `${name} 종목의 ${period} ${RANK_LABEL[key]} 순위를 50위까지 봅니다.`,
      path: `${path}/${key}`,
    }),
    robots: { index: false, follow: true },
  };
}
