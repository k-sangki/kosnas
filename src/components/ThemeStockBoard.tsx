"use client";

import { useMemo, useState } from "react";
import { StockList } from "./StockList";
import { capText } from "@/lib/screens";
import { valText, type ThemeStock } from "@/lib/themes";

type SortKey = "cap" | "val" | "ret";
type PeriodKey = 5 | 20 | 60;

const SORTS: [SortKey, string][] = [
  ["cap", "시가총액순"],
  ["val", "거래대금순"],
  ["ret", "수익률순"],
];

const PERIODS: PeriodKey[] = [5, 20, 60];

function earnLabel(s: ThemeStock) {
  if (s.opEok == null) return null;
  if (s.opEok > 0) return `영업이익 +${Math.round(s.opEok).toLocaleString()}억`;
  if (s.opEok < 0) return `영업적자 ${Math.round(s.opEok).toLocaleString()}억`;
  return "영업이익 0억";
}

/**
 * 테마 종목 표: 시가총액·거래대금(20일 중앙값)·기간 수익률 기준으로 정렬하고 5·20·60일 등락률을 비교한다.
 * 초기 SSR은 시가총액순 + 20일 기준으로 전체 종목과 관련 사업·거래대금·실적을 출력한다.
 */
export function ThemeStockBoard({
  stocks,
  from,
  asof,
}: {
  stocks: ThemeStock[];
  from?: string;
  asof: string;
}) {
  const [sort, setSort] = useState<SortKey>("cap");
  const [period, setPeriod] = useState<PeriodKey>(20);

  const ordered = useMemo(() => {
    const arr = [...stocks];
    if (sort === "val") {
      arr.sort((a, b) => (b.medValEok ?? -1) - (a.medValEok ?? -1));
    } else if (sort === "ret") {
      const k = String(period);
      arr.sort((a, b) => (b.r[k] ?? -9999) - (a.r[k] ?? -9999));
    } else {
      arr.sort((a, b) => (b.capEok || 0) - (a.capEok || 0));
    }
    return arr;
  }, [stocks, sort, period]);

  const rows = useMemo(
    () =>
      ordered.map((s) => {
        const parts = [s.note, `시총 ${capText(s.capEok)}`];
        const v = valText(s.medValEok);
        if (v) parts.push(`거래대금 ${v}`);
        const op = earnLabel(s);
        if (op) parts.push(op);
        return {
          code: s.code,
          name: s.name,
          tv: `KRX:${s.code}`,
          rs: s.rs ?? 0,
          market: s.market,
          close: s.close,
          chg: s.chg,
          r: s.r,
          above50: s.above50,
          fromHigh: s.fromHigh,
          capEok: s.capEok,
          ind: parts.join(" · "),
        };
      }),
    [ordered],
  );

  return (
    <>
      <div className="theme-controls no-capture">
        <div className="tabs" role="tablist" aria-label="정렬 기준">
          {SORTS.map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={sort === k}
              className={sort === k ? "on" : ""}
              onClick={() => setSort(k)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="tabs" role="tablist" aria-label="비교 기간">
          {PERIODS.map((p) => (
            <button
              key={p}
              type="button"
              role="tab"
              aria-selected={period === p}
              className={period === p ? "on" : ""}
              onClick={() => setPeriod(p)}
            >
              {p}일
            </button>
          ))}
        </div>
      </div>
      <StockList stocks={rows} from={from} asof={asof} period={period} showInd />
    </>
  );
}
