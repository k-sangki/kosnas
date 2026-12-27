/** DART 분기 실적 표기와 비교. 화면(client)에서도 쓰므로 자료 파일은 여기서 불러오지 않는다 */

/** 한 분기 실적(억원). rev0·op0는 전년 같은 분기 */
export interface Quarter {
  p: string;
  rev: number | null;
  op: number | null;
  net: number | null;
  rev0: number | null;
  op0: number | null;
}

/** '2026.3Q' → '2026년 3분기' */
export const periodText = (p: string) => p.replace(/^(\d{4})\.(\d)Q$/, "$1년 $2분기");
/** '2026.3Q' → '26.3분기' */
export const periodShort = (p: string) => p.replace(/^\d{2}(\d{2})\.(\d)Q$/, "$1.$2분기");

export const lastQ = (s: { q: Quarter[] }): Quarter | undefined => s.q[s.q.length - 1];

/** 억원 → '1.6조'·'2,612억'·'2.2억'(적자는 -) */
export function eokText(v: number | null | undefined) {
  if (v == null) return "-";
  const a = Math.abs(v);
  const sign = v < 0 ? "-" : "";
  if (a >= 9_999.5) return `${sign}${(a / 10_000).toFixed(1)}조`;
  return `${sign}${a >= 9.95 ? Math.round(a).toLocaleString("ko-KR") : a.toFixed(1)}억`;
}

/** 전년 같은 분기 대비 매출 증가율(%) */
export function revYoY(q: Quarter | undefined) {
  return q?.rev != null && q.rev0 != null && q.rev0 > 0 ? (q.rev / q.rev0 - 1) * 100 : null;
}

/** 영업이익의 전년 같은 분기 대비: '흑자전환'·'적자전환'·'적자 지속'·'+30%' */
export function opChange(q: Quarter | undefined) {
  if (q?.op == null || q.op0 == null) return null;
  if (q.op > 0 && q.op0 <= 0) return "흑자전환";
  if (q.op <= 0) return q.op0 > 0 ? "적자전환" : "적자 지속";
  return pct((q.op / q.op0 - 1) * 100);
}

/** '+30%'·'-5%'·'+1,050%'. 배수로 바꾸지 않고 늘 %로 쓴다(2026-12-27 SK) */
export function pct(v: number | null) {
  if (v == null) return null;
  const r = Math.round(v) || 0; // -0 방지
  return `${r > 0 ? "+" : ""}${r.toLocaleString("ko-KR")}%`;
}

/** 테마는 작은 회사가 많아 증가율 순위의 최소 분기 매출을 낮게 둔다(억원) */
export const THEME_GROWTH_MIN = 10;

/** 최근 분기 실적 통계(테마·섹터 공통). 아직 그 분기를 내지 않은 회사는 뺀다. minRev는 증가율 순위에 넣을 최소 분기 매출(억원, 올해·전년 모두 — 전년 매출이 거의 없던 회사가 수천 %로 1위가 되지 않게), top은 순위에 담을 수 */
export function earnStats<T extends { q: Quarter[] }>(stocks: T[], period: string, minRev = 0, top = 3) {
  const now = stocks.flatMap((s) => {
    const q = lastQ(s);
    return q && q.p === period ? [{ s, q, g: revYoY(q) }] : [];
  });
  const withOp = now.filter((x) => x.q.op != null);
  const grew = now.filter((x) => x.g != null);
  return {
    count: now.length,
    profit: withOp.filter((x) => x.q.op! > 0).length,
    loss: withOp.filter((x) => x.q.op! <= 0).length,
    toProfit: now.filter((x) => opChange(x.q) === "흑자전환").map((x) => x.s),
    toLoss: now.filter((x) => opChange(x.q) === "적자전환").map((x) => x.s),
    revUp: grew.filter((x) => x.g! > 0).length,
    revCount: grew.length,
    byOp: withOp.filter((x) => x.q.op! > 0).sort((a, b) => b.q.op! - a.q.op!).slice(0, top),
    byNet: now.filter((x) => (x.q.net ?? 0) > 0).sort((a, b) => b.q.net! - a.q.net!).slice(0, top),
    byRev: now.filter((x) => x.q.rev != null).sort((a, b) => b.q.rev! - a.q.rev!).slice(0, top),
    byGrowth: grew.filter((x) => x.g! > 0 && Math.min(x.q.rev!, x.q.rev0!) >= minRev).sort((a, b) => b.g! - a.g!).slice(0, top),
  };
}
