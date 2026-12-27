"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { announce, clearStamp } from "@/lib/live-stamp";
import { closedTradeWord, hhmm, nyDayName } from "@/lib/night";
import { shownQuote, type UsStocksData } from "@/lib/us-stocks-api";
import { StockLogo } from "./StockLogo";

const tone = (v: number) => (v > 0 ? "up" : v < 0 ? "down" : "");
const sign = (v: number) => (v > 0 ? "+" : "");
const num = (v: number) => v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** /api/us-stocks 를 30초마다(화면이 보일 때만) 읽는다 */
function useUsStocks() {
  const [d, setD] = useState<UsStocksData | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      if (document.visibilityState === "visible") {
        try {
          const r = await fetch("/api/us-stocks", { cache: "no-store" });
          const j = await r.json();
          if (!r.ok) throw new Error(j.error ?? r.status);
          if (!stop) {
            setD(j);
            announce(j.updated, 30_000);
            setErr(null);
          }
        } catch (e) {
          if (!stop) setErr(String(e));
        }
      }
      if (!stop) timer = setTimeout(tick, 30_000);
    };
    tick();
    const vis = () => document.visibilityState === "visible" && (clearTimeout(timer), tick());
    document.addEventListener("visibilitychange", vis);
    return () => {
      stop = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", vis);
      clearStamp();
    };
  }, []);
  return { d, err };
}

/** 종목 페이지 맨 위: 차트 없이 지금 가격과 등락률만 */
export function UsStockQuote({ ticker }: { ticker: string }) {
  const { d, err } = useUsStocks();
  const q = d?.items[ticker];
  const s = d ? shownQuote(q, d.weekend) : null;
  return (
    <div className="us-quote">
      {!s ? (
        <p className="muted">{err ? "가격을 불러오지 못했습니다. 잠시 뒤 다시 시도합니다." : d ? "지금은 가격을 받지 못했습니다." : "가격 불러오는 중…"}</p>
      ) : (
        <>
          <p className="night-price">
            <b className={tone(s.chg ?? 0)}>${num(s.price)}</b>
            {s.chg != null && s.base != null && (
              <span className={tone(s.chg)}>
                {sign(s.chg)}
                {num(s.price - s.base)} ({sign(s.chg)}
                {s.chg.toFixed(2)}%)
              </span>
            )}
          </p>
          <p className="muted small-note">
            {d!.weekend ? `${nyDayName(d!.closeAt)} 미국 마감 · 전 거래일 마감 대비` : "실시간 · 전일 미국 정규장 마감(뉴욕 16:00) 대비"} · {hhmm(d!.updated)} 갱신 · 해외 무기한선물로 본 참고 시세
            {d!.weekend && q?.price != null && q.close ? (
              <>
                {" "}
                · {closedTradeWord(d!.updated, d!.closeAt)} ${num(q.price)}{" "}
                <span className={tone(q.price - q.close)}>
                  ({sign(q.price - q.close)}
                  {((q.price / q.close - 1) * 100).toFixed(2)}%)
                </span>
              </>
            ) : null}
          </p>
        </>
      )}
    </div>
  );
}

export type UsStockRow = {
  ticker: string;
  slug: string;
  ko: string;
  logo: string | null;
  /** 유명 투자자 몇 명이 가졌나 */
  famous: number;
  /** 그들의 합계 평가액 표시('15.7억 달러')와 회사 지분 표시 */
  famousPct: string | null;
  /** 13F 기준일 뒤 상장이라 아직 신고가 없을 때 첫 공개 시기('2027년 2월 중순') */
  pending?: string | null;
  /** 시총 계산용 주식 수(가격 단위 — 예탁증서는 예탁증서 수)와 지금 가격이 없을 때 쓰는 13F 분기 말 가격 */
  capShares: number | null;
  refPrice: number | null;
  /** 유명 투자자 회사 지분 합계(%) — 보유자순 정렬의 두 번째 기준 */
  famousPctNum: number | null;
};

type SortKey = "cap" | "holders" | "abc";
const SORTS: [SortKey, string][] = [
  ["cap", "시총순"],
  ["holders", "보유자순"],
  ["abc", "알파벳순"],
];

/** 미장 '종목' 탭: 로고·종목 · 가격(등락) · 유명 투자자 보유를 한 줄씩. 누르면 종목 페이지 */
export function UsStockList({ rows }: { rows: UsStockRow[] }) {
  const { d, err } = useUsStocks();
  // 정렬(2026-12-16 SK): 기본 시총 큰 순, 보유자순·알파벳순, 고른 버튼을 한 번 더 누르면 거꾸로
  const [sort, setSort] = useState<{ key: SortKey; rev: boolean }>({ key: "cap", rev: false });
  const cap = (r: UsStockRow) => {
    const p = (d && shownQuote(d.items[r.ticker], d.weekend)?.price) ?? r.refPrice;
    return p != null && r.capShares != null ? p * r.capShares : -1;
  };
  const cmp: Record<SortKey, (a: UsStockRow, b: UsStockRow) => number> = {
    cap: (a, b) => cap(b) - cap(a),
    holders: (a, b) => b.famous - a.famous || (b.famousPctNum ?? -1) - (a.famousPctNum ?? -1) || cap(b) - cap(a),
    abc: (a, b) => a.ticker.localeCompare(b.ticker),
  };
  const sorted = [...rows].sort(cmp[sort.key]);
  if (sort.rev) sorted.reverse();
  return (
    <>
      <div className="us-sort" role="group" aria-label="종목 정렬">
        {SORTS.map(([k, label]) => {
          const on = sort.key === k;
          return (
            <button
              key={k}
              type="button"
              className={on ? "on" : undefined}
              aria-pressed={on}
              onClick={() => setSort((o) => (o.key === k ? { key: k, rev: !o.rev } : { key: k, rev: false }))}
            >
              {label}
              {on && <span aria-hidden> {sort.rev ? "↑" : "↓"}</span>}
              {on && <span className="sr-only">{sort.rev ? " 거꾸로" : ""}</span>}
            </button>
          );
        })}
      </div>
      <p className="us-h-head us-h-list muted small-note">
        <span>종목</span>
        <span>가격 · 등락</span>
        <span>유명 투자자 · 지분</span>
      </p>
      <ul className="us-stock-list">
        {sorted.map((r) => {
          const s = d ? shownQuote(d.items[r.ticker], d.weekend) : null;
          return (
            <li key={r.ticker}>
              <Link href={`/live/${r.slug}`}>
                <StockLogo src={r.logo} name={r.ko} size={32} />
                <span className="us-s-name">
                  <b>{r.ko}</b>
                  <small className="muted">{r.ticker}</small>
                </span>
                <span className="us-s-price">
                  {s ? (
                    <>
                      <b>${num(s.price)}</b>
                      {s.chg != null && (
                        <small className={tone(s.chg)}>
                          {sign(s.chg)}
                          {s.chg.toFixed(2)}%
                        </small>
                      )}
                    </>
                  ) : (
                    <small className="muted">-</small>
                  )}
                </span>
                <span className="us-s-inst">
                  {r.pending ? (
                    <small className="muted">13F {r.pending.replace(/^\d+년 /, "").replace(" 중순", "")} 공개</small>
                  ) : r.famous ? (
                    <>
                      <b className="fam-n">{r.famous}명</b>
                      {r.famousPct ? (
                        <b className="fam-pct">지분 {r.famousPct}</b>
                      ) : (
                        <small className="muted">지분 자료 없음</small>
                      )}
                    </>
                  ) : (
                    <small className="muted">유명 투자자 없음</small>
                  )}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      {err && <p className="muted small-note">가격을 불러오지 못했습니다. 잠시 뒤 다시 시도합니다.</p>}
    </>
  );
}
