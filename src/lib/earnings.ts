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

/** '+30%'·'-5%'. 두 배가 넘으면 '3.5배' */
export function pct(v: number | null) {
  if (v == null) return null;
  if (v >= 200) return `${(v / 100 + 1).toFixed(1)}배`;
  const r = Math.round(v);
  return `${r > 0 ? "+" : ""}${r}%`;
}
