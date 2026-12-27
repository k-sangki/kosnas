"use client";

import { announce, clearStamp } from "@/lib/live-stamp";
import { useEffect, useRef, useState } from "react";
import { MAIN_COINS, closedTradeWord, hhmm, nyDayName, type NightData } from "@/lib/night";
import type { LiveQuote } from "@/lib/live-quotes";
import { PriceLine } from "./PriceLine";

const tone = (v: number) => (v > 0 ? "up" : v < 0 ? "down" : "");
const sign = (v: number) => (v > 0 ? "+" : "");
const num = (v: number) => v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const KST = 9 * 3600_000;
/** 기준 시각을 한국 시각 'M/D HH:MM'으로 */
const at = (ms: number) => {
  const d = new Date(ms + KST);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()} ${hhmm(ms)}`;
};

/** 24시간 시세 한 종목(/api/night 의 extra). 30초마다(장중·주말처럼 구간이 끝났으면 5분마다) 다시 읽는다 */
export function LiveQuoteView({ q }: { q: Pick<LiveQuote, "coin" | "name" | "unit" | "basis"> }) {
  const [d, setD] = useState<NightData | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const live = useRef(true);

  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      if (document.visibilityState === "visible") {
        try {
          const r = await fetch("/api/night", { cache: "no-store" });
          const j = await r.json();
          if (!r.ok) throw new Error(j.error ?? r.status);
          live.current = j.window?.live !== false;
          if (!stop) {
            setD(j);
            announce(j.updated, live.current ? 30_000 : 300_000);
            setErr(null);
          }
        } catch (e) {
          if (!stop) setErr(String(e));
        }
      }
      if (!stop) timer = setTimeout(tick, live.current ? 30_000 : 300_000);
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

  const x = d?.extra?.[q.coin];
  // 주말(금요일 CME 마감 뒤)에는 원자재를 금요일 마감 대비로
  // 미국 주말에는 국내 앱처럼 금요일 하루 등락(금요일 마감 ÷ 전 거래일 마감)을 크게 보이고, 주말 거래는 따로 적는다
  const fri = x?.fri;
  const base = x?.wk?.close ?? fri?.prev ?? x?.prev ?? null;
  const shown = x ? (fri ? fri.close : x.price) : null;
  const chg = shown != null && base ? (shown / base - 1) * 100 : null;
  const u = q.unit ?? "";
  return (
    <section className="card night">
      <h1 className="night-title">{q.name} 실시간</h1>
      {!d ? (
        // data-snap: 서버(Worker)가 최근 값·기준 시각을 미리 넣는 자리(lib/snapshot.ts)
        <p className="muted" data-snap="live" data-coin={q.coin} data-name={q.name} data-unit={q.unit ?? ""} data-basis={q.basis} suppressHydrationWarning>
          {err ? `자료를 불러오지 못했습니다. 잠시 뒤 다시 시도합니다. (${err})` : "불러오는 중…"}
        </p>
      ) : !x ? (
        <p className="muted">지금은 {q.name} 가격을 받지 못했습니다.</p>
      ) : (
        <>
          <div className="night-head">
            <div>
              <p className="muted">
                실시간 · 30초마다 갱신 · 주말에도 거래 ·{" "}
                {MAIN_COINS.includes(q.coin as (typeof MAIN_COINS)[number])
                  ? "Hyperliquid 기본 거래소 무기한선물"
                  : "Hyperliquid(trade.xyz) 무기한선물 참고 시세(정규 거래소 공식 시세 아님)"}
              </p>
              <p className="night-price">
                <b className={tone(chg ?? 0)}>
                  {u}
                  {num(shown!)}
                </b>
                {chg != null && base && (
                  <span className={tone(chg)}>
                    {sign(chg)}
                    {num(shown! - base)} ({sign(chg)}
                    {chg.toFixed(2)}%)
                  </span>
                )}
              </p>
              {fri && (
                <p className="muted">
                  {closedTradeWord(d.updated, fri.at)} {u}
                  {num(x.price)}{" "}
                  <span className={tone(x.price - fri.close)}>
                    ({x.price >= fri.close ? "+" : ""}
                    {((x.price / fri.close - 1) * 100).toFixed(2)}%, {nyDayName(fri.at)} 마감 대비)
                  </span>
                </p>
              )}
            </div>
            <dl className="night-stats">
              <div>
                <dt>기준</dt>
                <dd>{x.wk ? `${nyDayName(x.wk.at)} CME 마감 대비(주말 추정)` : fri ? `${nyDayName(fri.at)} 미국 마감 · 전 거래일 대비` : x.prevAt ? q.basis : "24시간 전 대비"}</dd>
              </div>
              <div>
                <dt>기준 가격</dt>
                <dd>{base ? `${u}${num(base)}` : "-"}</dd>
              </div>
              {(x.wk?.at ?? fri?.at ?? x.prevAt) && (
                <div>
                  <dt>{fri ? `${nyDayName(fri.at)} 마감` : "기준 시각"}</dt>
                  <dd>{at((x.wk?.at ?? fri?.at ?? x.prevAt)!)}</dd>
                </div>
              )}
              <div>
                <dt>갱신</dt>
                <dd>{hhmm(d.updated)}</dd>
              </div>
            </dl>
          </div>
          {x.spark && x.spark.length > 1 && <PriceLine v={x.spark} t={x.sparkT} base={base ?? undefined} mark={x.wk?.atT} name={q.name} label={(p) => `${u}${num(p)}`} />}
          <p className="muted small-note">
            가로축은 한국 시각 15:45부터 다음 국내 개장(09:00)까지이고, 점선은 등락률 기준 가격이에요. 점선 위는 빨강, 아래는 파랑입니다. 해외 무기한선물로 본 참고값이며 정규 거래소
            시세와 다를 수 있습니다.
          </p>
        </>
      )}
      {d && err && <p className="muted small-note">마지막 갱신 뒤 자료를 받지 못했습니다.</p>}
    </section>
  );
}
