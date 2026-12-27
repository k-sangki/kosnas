import type { CSSProperties } from "react";
import Link from "next/link";
import { StockLogo } from "@/components/StockLogo";
import { eokText, lastQ, opChange, type Quarter } from "@/lib/earnings";

/** 섹터·테마 실적 화면의 색 있는 조각들. 빨강 = 흑자·증가, 파랑 = 적자·감소(국내 관례) */

/** 전년 대비 꼬리표: ▲ 빨강, ▼ 파랑. 글자·화살표가 함께 있어 색만으로 뜻을 나타내지 않는다 */
export function ChangePill({ text }: { text: string | null }) {
  if (!text) return null;
  const down = /^-|적자/.test(text);
  const flat = text === "0%";
  return (
    <span className={`chg-pill${flat ? "" : down ? " dn" : " up"}`}>
      {flat || /적자|흑자/.test(text) ? "" : down ? "▼ " : "▲ "}
      {text.replace(/^[+-]/, "")}
    </span>
  );
}

/** 다섯 분기 막대(영업이익 또는 매출). 0을 기준으로 흑자는 위, 적자는 아래. 최근 분기만 진하게 */
export function OpBars({ q, by = "op" }: { q: Quarter[]; by?: "op" | "rev" }) {
  const v = q.map((x) => x[by] ?? 0);
  const hi = Math.max(0, ...v);
  const lo = Math.min(0, ...v);
  const h = (x: number) => (x / (hi - lo || 1)) * 24;
  return (
    <svg className="op-bars" viewBox="0 0 48 26" width="48" height="26" aria-hidden>
      {v.map((x, i) => (
        <rect key={q[i].p} x={i * 10} width="7" rx="1.5" y={1 + h(hi) - (x > 0 ? h(x) : 0)} height={Math.max(Math.abs(h(x)), 1)} className={`${x < 0 ? "neg" : by === "rev" ? "rev" : "pos"}${i < v.length - 1 ? " old" : ""}`} />
      ))}
    </svg>
  );
}

/** 대표 기업 목록 */
export function Leaders({ rows }: { rows: { code: string; name: string; why: string; q: Quarter[]; logo: string | null; color?: string; tag?: string | null }[] }) {
  return (
    <ul className="leaders lead-color">
      {rows.map((x) => {
        const q = lastQ(x);
        return (
          <li key={x.code} style={{ "--c": x.color ?? "var(--acc)" } as CSSProperties}>
            <StockLogo src={x.logo} name={x.name} size={40} />
            <span className="lead-main">
              <b>{x.name}</b>
              {x.tag && <span className="ind-tag">{x.tag}</span>}
              <small>{x.why}</small>
            </span>
            <OpBars q={x.q} />
            <span className="lead-num">
              <b className={`num${(q?.op ?? 0) < 0 ? " down" : ""}`}>{eokText(q?.op)}</b>
              <ChangePill text={opChange(q)} />
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** 상위 종목: 묶음마다 1위를 가득 찬 막대로 놓고 길이로 비교한다 */
export function TopBars({ groups }: { groups: { label: string; /** 50위까지 보는 순위 페이지 */ href: string; rows: { code: string; name: string; text: string | null; v: number; logo: string | null }[] }[] }) {
  return (
    <dl className="earn-top bars">
      {groups.map(
        ({ label, href, rows }) =>
          rows.length > 0 && (
            <div key={label}>
              <dt>
                <Link href={href}>
                  {label} <span aria-hidden>›</span>
                </Link>
              </dt>
              {rows.map((x, i) => (
                <dd key={x.code} style={{ "--w": `${Math.max(2, (x.v / (rows[0].v || 1)) * 100)}%` } as CSSProperties}>
                  <span className="rank">{i + 1}</span> <StockLogo src={x.logo} name={x.name} size={22} /> {x.name} <b className="num">{x.text}</b>
                </dd>
              ))}
            </div>
          ),
      )}
    </dl>
  );
}

/** 흑자·적자 종목 수 */
export function SplitBar({ profit, loss }: { profit: number; loss: number }) {
  return (
    <div className="earn-stat wide">
      <span className="split-label">
        <span>
          <i className="sq up" aria-hidden /> 흑자 <b>{profit}</b>
        </span>
        <span>
          <i className="sq dn" aria-hidden /> 적자 <b>{loss}</b>
        </span>
      </span>
      <span className="split" aria-hidden>
        <i className="up" style={{ flexGrow: profit }} />
        <i className="dn" style={{ flexGrow: loss }} />
      </span>
    </div>
  );
}

/** 비율 한 칸 */
export function StatMeter({ label, value }: { label: string; value: number | null | undefined }) {
  if (value == null) return null;
  return (
    <div className="earn-stat">
      <span>{label}</span>
      <b>{value}%</b>
      <span className="meter" aria-hidden>
        <i style={{ width: `${value}%` }} />
      </span>
    </div>
  );
}
