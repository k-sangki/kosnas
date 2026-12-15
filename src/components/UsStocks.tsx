"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { announce, clearStamp } from "@/lib/live-stamp";
import { hhmm } from "@/lib/night";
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
            {d!.weekend ? "금요일 미국 마감 · 전 거래일 마감 대비" : "실시간 · 전일 미국 정규장 마감(뉴욕 16:00) 대비"} · {hhmm(d!.updated)} 갱신 · 해외 무기한선물로 본 참고 시세
            {d!.weekend && q?.price != null && q.close ? (
              <>
                {" "}
                · 주말 거래 ${num(q.price)}{" "}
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
  famousValue: string | null;
  famousPct: string | null;
};

/** 미장 '종목' 탭: 로고·종목 · 가격(등락) · 유명 투자자 보유를 한 줄씩. 누르면 종목 페이지 */
export function UsStockList({ rows }: { rows: UsStockRow[] }) {
  const { d, err } = useUsStocks();
  return (
    <>
      <ul className="us-stock-list">
        {rows.map((r) => {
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
                  {r.famous ? (
                    <>
                      <b>{r.famousValue}</b>
                      <small className="muted">
                        <span className="fam-count">{r.famous}명</span>
                        {r.famousPct ? ` 지분 ${r.famousPct}` : ""}
                      </small>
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
