"use client";

import { useEffect, useState } from "react";
import type { RecordSummary, WindowStat } from "@/lib/night-record";
import { Fold } from "./Fold";

const sgn = (v: number) => (v > 0 ? "+" : v < 0 ? "−" : "");
const p2 = (v: number) => `${sgn(v)}${Math.abs(v).toFixed(2)}`;
const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;

/**
 * 추정 적중 기록 한 줄: 최근 30거래일 '09:00 직전 추정 vs KRX 코스피200 선물 주간 시가'의 평균 차이와 방향.
 * 맞은 날도 틀린 날도 그대로 공개한다(추정치라 유동성이 얇은 밤에는 크게 어긋날 수 있다).
 */
export function NightRecordLine({ refresh }: { refresh: number }) {
  const [s, setS] = useState<RecordSummary | null>(null);
  useEffect(() => {
    let stop = false;
    fetch("/api/night-record")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => !stop && j && setS(j as RecordSummary))
      .catch(() => undefined);
    return () => {
      stop = true;
    };
  }, [refresh]);
  if (!s) return null;
  const rawWins: [string, WindowStat | undefined][] = [
    ["최근 20거래일", s.windows?.d20],
    ["최근 60거래일", s.windows?.d60],
    ["최근 120거래일", s.windows?.d120],
  ];
  const winList = rawWins.filter((x): x is [string, WindowStat] => !!x[1]);
  return (
    <div className="night-rec">
      <Fold
        small
        title={
          s.n === 0 ? (
            <>
              <span className="night-ctx-tag">적중 검증</span>매일 09:20쯤 09:00 추정값과 실제 KRX 선물 시가를 비교해 누적 공개합니다
            </>
          ) : (
            <>
              <span className="night-ctx-tag">적중 검증</span>
              누적 {s.n}거래일 평균 절대 오차(MAE) <b>{s.mae!.toFixed(2)}%p</b>
              {s.medianAe != null && ` · 중앙값 ${s.medianAe.toFixed(2)}%p`}
              {s.dirN > 0 && ` · 방향 ${s.dirHit}/${s.dirN}(${s.dirRate != null ? `${s.dirRate.toFixed(1)}%` : `${Math.round((s.dirHit / s.dirN) * 100)}%`})`}
            </>
          )
        }
      >
        {s.n > 0 && (
          <>
            <dl className="inv-facts">
              <div>
                <dt>검증 기간·표본</dt>
                <dd>
                  {s.since} ~ {s.until ?? s.rows[0]?.day} ({s.n}거래일)
                </dd>
              </div>
              <div>
                <dt>평균 절대 오차 (MAE)</dt>
                <dd>{s.mae!.toFixed(2)}%p</dd>
              </div>
              {s.medianAe != null && (
                <div>
                  <dt>중앙값 오차</dt>
                  <dd>{s.medianAe.toFixed(2)}%p</dd>
                </div>
              )}
              {s.maxAe != null && (
                <div>
                  <dt>최대 오차</dt>
                  <dd>
                    {s.maxAe.toFixed(2)}%p{s.maxAeDay ? ` (${md(s.maxAeDay)})` : ""}
                  </dd>
                </div>
              )}
              {s.dirN > 0 && (
                <div>
                  <dt>방향 일치율</dt>
                  <dd>
                    {s.dirHit}/{s.dirN} ({s.dirRate != null ? `${s.dirRate.toFixed(1)}%` : `${Math.round((s.dirHit / s.dirN) * 100)}%`})
                  </dd>
                </div>
              )}
            </dl>
            {s.n < 20 && (
              <p className="muted small-note">
                현재 누적 표본이 {s.n}거래일로 적습니다. 20거래일 이상 데이터가 쌓이기 전까지는 통계 해석에 주의하세요.
              </p>
            )}
            {winList.length > 0 && (
              <p className="muted small-note">
                구간별 요약:{" "}
                {winList
                  .map(
                    ([label, w]) =>
                      `${label} MAE ${w.mae.toFixed(2)}%p · 중앙값 ${w.medianAe.toFixed(2)}%p · 최대 ${w.maxAe.toFixed(2)}%p${w.dirRate != null ? ` · 방향 ${w.dirRate.toFixed(1)}%` : ""}`,
                  )
                  .join(" / ")}
              </p>
            )}
            <table className="night-rec-table">
              <thead>
                <tr>
                  <th>날짜</th>
                  <th>09:00 추정</th>
                  <th>실제 시가</th>
                  <th>오차</th>
                </tr>
              </thead>
              <tbody>
                {s.rows.map((r) => {
                  const e = (r.est / r.base - 1) * 100;
                  const o = (r.open / r.base - 1) * 100;
                  return (
                    <tr key={r.day}>
                      <td>
                        {md(r.day)}
                        {r.weekend && <small className="muted"> 주말</small>}
                      </td>
                      <td className={e > 0 ? "up" : e < 0 ? "down" : ""}>{p2(e)}%</td>
                      <td className={o > 0 ? "up" : o < 0 ? "down" : ""}>{p2(o)}%</td>
                      <td>
                        {Math.abs(r.err).toFixed(2)}%p{r.hit === false && <small className="muted"> 방향 불일치</small>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </>
        )}
        <p className="muted">
          장 시작 직전(09:00) 저장된 추정값과 그날 한국거래소(KRX) 코스피200 선물 주간 시가를 전일 주간 종가 대비 등락률로 사후 보정 없이 비교합니다(주간 종가가 없거나 분기 만기 다음 날은 15:45 추정 기준가 대비로 계산하며 방향 통계에서 제외). 휴장일·거래 중단일은 기록하지 않습니다. 06:00 KRX 야간선물 공식 종가는 자동 수집하지 않아 이 표는 개장 전(09:00) 추정 오차만 검증합니다. 추정 정확도는 투자 성과가 아니며 매수·매도를 권하지 않습니다.
        </p>
      </Fold>
    </div>
  );
}

/** 종목(삼성전자·SK하이닉스) 적중 기록 한 줄: 09:00 추정 원화 가격 vs 그날 KRX 시가, 전일 KRX 종가 대비 등락률 차이 */
export function StockRecordLine({ coin }: { coin: string }) {
  const [s, setS] = useState<RecordSummary | null>(null);
  useEffect(() => {
    let stop = false;
    fetch("/api/night-record")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => !stop && j && setS(j as RecordSummary))
      .catch(() => undefined);
    return () => {
      stop = true;
    };
  }, []);
  if (!s) return null;
  const k = s.stocks?.[coin];
  return (
    <div className="night-rec">
      <Fold
        small
        title={
          !k || k.n === 0 ? (
            <>
              <span className="night-ctx-tag">적중 기록</span>11월 12일부터 매일 09:20쯤 09:00 추정과 실제 시가를 비교해 공개합니다
            </>
          ) : (
            <>
              <span className="night-ctx-tag">적중 기록</span>
              최근 {k.n}거래일 추정과 실제 시가 차이 평균 <b>{k.mae!.toFixed(2)}%p</b> · 방향 {k.dirHit}/{k.n} 맞음
            </>
          )
        }
      >
        {k && k.n > 0 && (
          <table className="night-rec-table">
            <thead>
              <tr>
                <th>날짜</th>
                <th>09:00 추정</th>
                <th>실제 시가</th>
                <th>차이</th>
              </tr>
            </thead>
            <tbody>
              {k.rows.map((r) => {
                const e = (r.est / r.base - 1) * 100;
                const o = (r.open / r.base - 1) * 100;
                return (
                  <tr key={r.day}>
                    <td>{md(r.day)}</td>
                    <td className={e > 0 ? "up" : e < 0 ? "down" : ""}>{p2(e)}%</td>
                    <td className={o > 0 ? "up" : o < 0 ? "down" : ""}>{p2(o)}%</td>
                    <td>
                      {Math.abs(r.err).toFixed(2)}%p{!r.hit && <small className="muted"> 방향 틀림</small>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        <p className="muted">
          09:00 직전 추정 원화 가격과 그날 한국거래소 정규장 시가를, 전일 KRX 종가 대비 등락률로 견준 차이입니다. 추정 원화 가격은 KRX 종가에 종가 시각(15:30) 대비 무기한선물
          원화 환산값의 변화율을 곱한 값입니다. 맞은 날과 틀린 날을 모두 그대로 남기며, 지나간 기록이라 앞으로의 정확도를 보장하지 않습니다.
        </p>
      </Fold>
    </div>
  );
}
