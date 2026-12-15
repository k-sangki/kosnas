import raw from "@/data/pelosi.json";
import type { Slice } from "./investors13f";
import { koName } from "./ko-names";

/**
 * 낸시 펠로시(미국 하원의원) 주식 보유·거래(2026-12-16 SK).
 * 13F가 아니라 하원 사무처의 연간 재산 신고(전년 말 보유, 가치 구간)와 거래 신고(PTR)로 만든다(collector/pelosi.py).
 * 금액은 신고서의 구간 그대로이고, 비중은 구간 가운데 값으로 셈한 추정이다.
 */
export type PelosiHolding = { ticker: string; name: string; kind: "stock" | "option"; low: number; high: number | null; desc: string | null };
export type PelosiTrade = PelosiHolding & {
  date: string;
  filed: string;
  doc: string;
  type: "buy" | "sell" | "sell_partial" | "exchange";
};
type Data = {
  updated: string;
  source: string;
  annual: { as_of: string; filed: string; doc: string; url: string };
  holdings: PelosiHolding[];
  trades: PelosiTrade[];
  ptr_base: string;
};

const DATA = raw as Data;
export const PELOSI = DATA;
export const PELOSI_ID = "pelosi";
export const PELOSI_NAME = "낸시 펠로시";
export const PELOSI_ROLE = "민주당 하원의원(전 하원의장)";
/** 투자자 색 점(13F 투자자 팔레트와 겹치지 않는 색) */
export const PELOSI_COLOR = "#d946ef";

/** 구간 가운데 값(상한이 없으면 하한의 1.5배) — 비중 추정용 */
const mid = (h: { low: number; high: number | null }) => (h.high == null ? h.low * 1.5 : (h.low + h.high) / 2);

/** 1,000,001 → '100만', 25,000,000 → '2,500만' 달러 단위 */
function man(v: number) {
  const m = Math.round(v / 10_000);
  return m >= 10_000 ? `${(m / 10_000).toLocaleString("ko-KR", { maximumFractionDigits: 1 })}억` : `${m.toLocaleString("ko-KR")}만`;
}
export function rangeText(low: number, high: number | null) {
  if (!low && !high) return "가치 신고 없음";
  if (high == null) return low < 1_001 ? "소액" : `${man(low)} 달러 넘게`;
  return `${man(low)}~${man(high)} 달러`;
}

/** 지금(연간 신고 기준) 보유: 같은 종목의 주식·콜옵션은 한 줄로, 추정 가운데 값 큰 순 */
export type PelosiRow = { ticker: string; name: string; low: number; high: number | null; hasStock: boolean; hasOption: boolean; est: number };
export function pelosiHoldings(): PelosiRow[] {
  const m = new Map<string, PelosiRow>();
  for (const h of DATA.holdings) {
    if (!h.low && !h.high) continue; // 연말에 이미 없던 것(가치 '없음')
    const r = m.get(h.ticker) ?? { ticker: h.ticker, name: h.name, low: 0, high: 0, hasStock: false, hasOption: false, est: 0 };
    r.low += h.low;
    r.high = r.high == null || h.high == null ? null : r.high + h.high;
    r.est += mid(h);
    if (h.kind === "stock") r.hasStock = true;
    else r.hasOption = true;
    m.set(h.ticker, r);
  }
  return [...m.values()].sort((a, b) => b.est - a.est);
}

/** 파이차트: 구간 가운데 값으로 셈한 추정 비중(1% 미만은 기타) */
export function pelosiSlices(min = 1): Slice[] {
  const rows = pelosiHoldings();
  const total = rows.reduce((s, r) => s + r.est, 0) || 1;
  const big = rows
    .map((r) => ({ key: r.ticker, name: koName(r.ticker, r.name), ticker: r.ticker, tag: r.hasOption && !r.hasStock ? "콜옵션" : "", weight: (r.est / total) * 100 }))
    .filter((s) => s.weight >= min);
  const rest = 100 - big.reduce((s, x) => s + x.weight, 0);
  return rest >= 0.05 ? [...big, { key: "etc", name: "기타", ticker: null, tag: "", weight: rest }] : big;
}

export const TRADE_KO: Record<PelosiTrade["type"], string> = { buy: "매수", sell: "매도", sell_partial: "일부 매도", exchange: "교환" };

/** 신고서 설명(영어)을 짧은 한국어로. 모르는 형식은 null */
export function tradeNote(t: PelosiTrade): string | null {
  const d = t.desc ?? "";
  let m = d.match(/Purchased ([\d,]+) call options? with a strike price of \$([\d.,]+) and an expiration date of ([\d/]+)/i);
  if (m) return `콜옵션 ${m[1]}계약 매수 · 행사가 ${m[2]}달러 · 만기 ${m[3]}`;
  m = d.match(/Exercised ([\d,]+) call options?.*?\(([\d,]+) shares\).*?strike price of \$([\d.,]+)/i);
  if (m) return `콜옵션 ${m[1]}계약 행사로 ${m[2]}주 매수 · 행사가 ${m[3]}달러`;
  m = d.match(/^(Purchased|Sold) ([\d,]+) shares/i);
  if (m) return `${m[2]}주 ${m[1].toLowerCase() === "sold" ? "매도" : "매수"}`;
  m = d.match(/Contribution of ([\d,]+) shares.*Donor-Advised Fund/i);
  if (m) return `${m[1]}주를 기부자 조언 기금에 기부`;
  if (/merger/i.test(d)) return "합병으로 현금 정산";
  if (/spinoff/i.test(d)) return "분할 상장으로 받은 주식";
  return null;
}

export const ptrUrl = (t: PelosiTrade) => `${DATA.ptr_base}${t.filed.slice(0, 4)}/${t.doc}.pdf`;

/** 종목 페이지용: 이 종목의 연말 보유와 그 뒤 거래 */
export function pelosiFor(ticker: string) {
  const h = pelosiHoldings().find((r) => r.ticker === ticker) ?? null;
  const trades = DATA.trades.filter((t) => t.ticker === ticker);
  return h || trades.length ? { holding: h, trades } : null;
}

/** '2025년 말' */
export const asOfText = () => `${DATA.annual.as_of.slice(0, 4)}년 말`;
