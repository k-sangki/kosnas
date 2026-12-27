"use client";

import { useState, type CSSProperties } from "react";
import { ChangePill, OpBars } from "@/components/EarnVisuals";
import { StockLogo } from "@/components/StockLogo";
import type { RankKey, RankRow } from "@/lib/earn-rank";

const STEP = 10;

/** 실적 순위: 10위까지 보이고 누를 때마다 10개씩 더 */
export function RankList({ rows, active }: { rows: (RankRow & { logo: string | null })[]; active: RankKey }) {
  const [shown, setShown] = useState(STEP);
  return (
    <>
      <ol className={`rank-list${active === "growth" ? " wide-num" : ""}`}>
        {rows.slice(0, shown).map((x, i) => (
          <li key={x.code} style={{ "--w": Math.max(2, (x.v / (rows[0].v || 1)) * 100) } as CSSProperties}>
            <span className={`rank-no${i < 3 ? " top" : ""}`}>{i + 1}</span>
            <StockLogo src={x.logo} name={x.name} size={36} />
            <span className="lead-main">
              <b>{x.name}</b>
              <small className="muted">{x.note}</small>
            </span>
            <OpBars q={x.q} by={active === "rev" || active === "growth" ? "rev" : "op"} />
            <span className="lead-num">
              <b className="num">{x.text}</b>
              {active === "growth" ? <small className="muted">{x.sub}</small> : <ChangePill text={x.sub} />}
            </span>
          </li>
        ))}
      </ol>
      {rows.length > shown && (
        <button type="button" className="more-btn no-capture" onClick={() => setShown(shown + STEP)}>
          더보기 ({Math.min(shown + STEP, rows.length)}위까지)
        </button>
      )}
    </>
  );
}
