"use client";

import { useMemo, useState } from "react";
import { eokText, lastQ, opChange, pct, periodShort, revYoY, type Quarter } from "@/lib/earnings";

/** 표에 필요한 것만(테마·섹터 공통). note는 이름 아래 작은 글씨(관련 사업·산업) */
type BoardStock = { code: string; name: string; market: string; note: string; q: Quarter[] };

type SortKey = "op" | "rev" | "growth";

const SORTS: [SortKey, string][] = [
  ["op", "영업이익순"],
  ["rev", "매출순"],
  ["growth", "매출 증가율순"],
];

const value = (s: BoardStock, k: SortKey) => {
  const q = lastQ(s);
  return (k === "op" ? q?.op : k === "rev" ? q?.rev : revYoY(q)) ?? -Infinity;
};

/** 다섯 분기 영업이익 막대. 0을 기준으로 흑자는 위, 적자는 아래 */
function OpBars({ q }: { q: Quarter[] }) {
  const v = q.map((x) => x.op ?? 0);
  const hi = Math.max(0, ...v);
  const lo = Math.min(0, ...v);
  const h = (x: number) => (x / (hi - lo || 1)) * 24;
  return (
    <svg className="op-bars" viewBox="0 0 48 26" width="48" height="26" aria-hidden>
      {v.map((x, i) => (
        <rect key={q[i].p} x={i * 10} width="7" rx="1.5" y={1 + h(hi) - (x > 0 ? h(x) : 0)} height={Math.max(Math.abs(h(x)), 1)} className={x < 0 ? "neg" : "pos"} />
      ))}
    </svg>
  );
}

/** 테마 종목 표: 관련 사업과 최근 분기 실적. 누르면 다섯 분기 표가 열린다. 처음 HTML은 영업이익순 전체 종목 */
export function ThemeStockBoard({ stocks, limit = Infinity, noRevenue }: { stocks: BoardStock[]; /** 처음에 보일 종목 수. 나머지는 더보기 */ limit?: number; /** 금융처럼 매출을 비교하지 않는 업종 */ noRevenue?: boolean }) {
  const [sort, setSort] = useState<SortKey>("op");
  const [open, setOpen] = useState<string | null>(null);
  const [shown, setShown] = useState(limit);
  const ordered = useMemo(() => [...stocks].sort((a, b) => (value(b, sort) > value(a, sort) ? 1 : value(b, sort) < value(a, sort) ? -1 : 0)), [stocks, sort]);

  return (
    <>
      {!noRevenue && (
        <div className="seg small no-capture" role="group" aria-label="정렬 기준">
          {SORTS.map(([k, label]) => (
            <button key={k} type="button" aria-pressed={sort === k} onClick={() => setSort(k)}>
              {label}
            </button>
          ))}
        </div>
      )}
      <ul className="stocks earn-list">
        {ordered.slice(0, shown).map((s) => {
          const q = lastQ(s);
          const g = pct(revYoY(q));
          const main = sort === "rev" ? eokText(q?.rev) : sort === "growth" ? (g ?? "-") : eokText(q?.op);
          const neg = sort === "op" ? (q?.op ?? 0) < 0 : sort === "growth" ? (revYoY(q) ?? 0) < 0 : false;
          const sub = sort === "op" ? opChange(q) : sort === "rev" ? g : `매출 ${eokText(q?.rev)}`;
          return (
            <li key={s.code}>
              <button className="stock-row" aria-expanded={open === s.code} onClick={() => setOpen(open === s.code ? null : s.code)}>
                <span className="stock-name">
                  {s.name}
                  <small className="muted stock-sub">{s.note}</small>
                </span>
                <OpBars q={s.q} />
                <span className="earn-num">
                  <b className={`num${neg ? " down" : ""}`}>{main}</b>
                  <small className="muted">{sub ?? ""}</small>
                </span>
                <i className="tri" aria-hidden />
              </button>
              {open === s.code && (
                <div className="earn-detail">
                  <table className="ptable">
                    <thead>
                      <tr>
                        <th>분기</th>
                        <th>매출</th>
                        <th>전년 대비</th>
                        <th>영업이익</th>
                        <th>순이익</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...s.q].reverse().map((x) => (
                        <tr key={x.p}>
                          <td>{periodShort(x.p)}</td>
                          <td>{eokText(x.rev)}</td>
                          <td>{pct(revYoY(x)) ?? "-"}</td>
                          <td className={(x.op ?? 0) < 0 ? "down" : ""}>{eokText(x.op)}</td>
                          <td className={(x.net ?? 0) < 0 ? "down" : ""}>{eokText(x.net)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <p className="muted small-note">
                    {s.market === "KOSPI" ? "코스피" : "코스닥"} {s.code} ·{" "}
                    <a href={`https://finance.naver.com/item/main.naver?code=${s.code}`} target="_blank" rel="noopener nofollow" className="inline-link">
                      네이버 증권에서 주가 보기
                    </a>
                  </p>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {ordered.length > shown && (
        <button type="button" className="more-btn no-capture" onClick={() => setShown(shown + 50)}>
          더보기 ({ordered.length - shown}종목 남음)
        </button>
      )}
      <p className="muted small-note">막대는 최근 다섯 분기 영업이익(파란색은 적자)입니다.</p>
    </>
  );
}
