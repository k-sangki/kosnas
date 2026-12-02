"use client";

import { useState } from "react";
import data from "@/data/fear-greed.json";
import fomoData from "@/data/fomo.json";
import {
  bandOf,
  BANDS,
  fomoBandName,
  FOMO_PARTS,
  FOMO_VISIBLE,
  type FgSummary,
  type FomoSummary,
} from "@/lib/fear-greed";

type Market = { all: FgSummary; semi: FgSummary };
const D = data as unknown as { updated: string; kr: Market; us: Market };
const F = fomoData as unknown as {
  updated: string | null;
  kr: FomoSummary | null;
};

const CX = 100;
const CY = 100;
const R_OUT = 94;
const R_IN = 66;

/** 값(0~100) → 원 위의 점. 0은 왼쪽 끝, 100은 오른쪽 끝 */
function pt(v: number, r: number): [number, number] {
  const a = Math.PI * (1 - v / 100);
  return [CX + r * Math.cos(a), CY - r * Math.sin(a)];
}

function arc(a: number, b: number) {
  const [x1, y1] = pt(a, R_OUT);
  const [x2, y2] = pt(b, R_OUT);
  const [x3, y3] = pt(b, R_IN);
  const [x4, y4] = pt(a, R_IN);
  const f = (n: number) => n.toFixed(2);
  return `M${f(x1)},${f(y1)}A${R_OUT},${R_OUT} 0 0 1 ${f(x2)},${f(y2)}L${f(x3)},${f(y3)}A${R_IN},${R_IN} 0 0 0 ${f(x4)},${f(y4)}Z`;
}

/** 왼쪽(0)을 가리키는 바늘. 값만큼 시계 방향으로 돌린다 */
const NEEDLE = `M${CX},${CY - 4.5}L${CX - 80},${CY}L${CX},${CY + 4.5}Z`;

function Gauge({
  s,
  label,
  what = "공포·탐욕 추정",
  name,
}: {
  s: { score: number; week: number };
  label: string;
  what?: string;
  name?: string;
}) {
  const band = bandOf(s.score);
  return (
    <svg
      viewBox="0 0 200 104"
      className="fg-gauge"
      role="img"
      aria-label={`${label} ${what} ${s.score}, ${name ?? band.name}. 1주 전 ${s.week}`}
    >
      {BANDS.map((b) => (
        <path
          key={b.name}
          d={arc(b.from + 0.8, b.to - 0.8)}
          className={`fg-band fg-${b.tone}${b === band ? " on" : ""}`}
        />
      ))}
      {/* 1주 전 바늘(흐리게) → 지금 바늘. 둘을 같이 보면 어느 쪽으로 움직였는지 보인다 */}
      <path
        d={NEEDLE}
        className="fg-needle ghost"
        style={{ transform: `rotate(${s.week * 1.8}deg)` }}
      />
      <path
        d={NEEDLE}
        className="fg-needle"
        style={{ transform: `rotate(${s.score * 1.8}deg)` }}
      />
      <circle cx={CX} cy={CY} r={7} className="fg-hub" />
    </svg>
  );
}

/** 언제 값인지: 장중이면 'HH:MM 장중'(한국 시각), 아니면 'M/D 마감' */
function asOf(s: FgSummary, md: string) {
  if (s.live && D.updated) return `${D.updated.slice(11, 16)} 장중`;
  return `${md} 마감`;
}

function Panel({
  name,
  s,
  kind,
}: {
  name: string;
  s: FgSummary;
  kind: string;
}) {
  const band = bandOf(s.score);
  const diff = s.score - s.week;
  const md = `${Number(s.date.slice(5, 7))}/${Number(s.date.slice(8, 10))}`;
  const change = (
    <span className="fg-sub" title={`${md} 기준`}>
      1주 전 {s.week}{" "}
      <b className={diff > 0 ? "up" : diff < 0 ? "down" : ""}>
        {diff > 0 ? "▲" : diff < 0 ? "▼" : "−"}
        {Math.abs(diff) || ""}
      </b>
    </span>
  );
  return (
    <div className="fg-panel">
      <Gauge s={s} label={`${name} ${kind}`} />
      <div className="fg-text">
        <span className="fg-val">
          <b className="fg-mkt">{name}</b>{" "}
          <b className={`fg-num fg-t-${band.tone}`}>{s.score}</b>
        </span>
        <span className={`fg-name fg-t-${band.tone}`}>{band.name}</span>
        {change}
        <span className="fg-sub">{asOf(s, md)}</span>
      </div>
    </div>
  );
}

/**
 * 국장 FOMO 지수 추정(2026-12-02 SK). 공포·탐욕이 놓치는 반등 초입의 단기 추격·쏠림을 본다. 계산 방법은 설명 글에 접어 두었다.
 */
function Fomo({ s }: { s: FomoSummary }) {
  const band = bandOf(s.score);
  const name = fomoBandName(s.score);
  const diff = s.score - s.week;
  const md = `${Number(s.date.slice(5, 7))}/${Number(s.date.slice(8, 10))}`;
  return (
    <div className="fg-panel fg-fomo">
      <div className="fg-fomo-top">
        <span className="fg-val">
          <b className="fg-mkt">국장 FOMO</b>{" "}
          <b className={`fg-num fg-t-${band.tone}`}>{s.score}</b>{" "}
          <span className={`fg-name fg-t-${band.tone}`}>{name}</span>
        </span>
        <span className="fg-sub">
          1주 전 {s.week}{" "}
          <b className={diff > 0 ? "up" : diff < 0 ? "down" : ""}>
            {diff > 0 ? "▲" : diff < 0 ? "▼" : "−"}
            {Math.abs(diff) || ""}
          </b>{" "}
          · {md} 마감
        </span>
      </div>
      <FomoPath s={s} />
      <span className="fg-sub fg-parts">
        {FOMO_PARTS.map(([k, n]) => (
          <span key={k}>
            {n} {s.parts[k] ?? "−"}
          </span>
        ))}
      </span>
    </div>
  );
}

/** 지나온 길: 최근 60거래일 선 그래프. 세로축에 다섯 단계를 띠로 깐다(2026-12-02 SK) */
function FomoPath({ s }: { s: FomoSummary }) {
  const W = 320;
  const H = 128;
  const L = 34; // 왼쪽 단계 이름 칸
  const T = 4;
  const B = 14; // 아래 날짜 칸
  const ph = H - T - B;
  const y = (v: number) => T + ph * (1 - v / 100);
  const h = s.hist;
  const x = (i: number) => L + ((W - L - 6) * i) / Math.max(1, h.length - 1);
  const line = h
    .map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`)
    .join("");
  const cur = bandOf(s.score);
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="fomo-path"
      role="img"
      aria-label={`국장 FOMO 추정 최근 ${h.length}거래일 추이, 오늘 ${s.score} ${fomoBandName(s.score)}`}
    >
      {BANDS.map((b, i) => (
        <g key={b.name}>
          <rect
            x={L}
            y={y(b.to)}
            width={W - L}
            height={y(b.from) - y(b.to)}
            className={`fomo-band${i % 2 ? " alt" : ""}${b === cur ? ` on fg-${b.tone}` : ""}`}
          />
          <text
            x={L - 4}
            y={(y(b.from) + y(b.to)) / 2}
            className={`fomo-lab${b === cur ? ` on fg-t-${b.tone}` : ""}`}
            textAnchor="end"
            dominantBaseline="middle"
          >
            {fomoBandName((b.from + b.to) / 2)}
          </text>
        </g>
      ))}
      <path d={line} className="fomo-line" />
      <circle
        cx={x(h.length - 1)}
        cy={y(h[h.length - 1])}
        r={3.5}
        className={`fomo-dot fg-${cur.tone}`}
      />
      <text x={L} y={H - 2} className="fomo-axis">
        {h.length}거래일 전
      </text>
      <text x={W - 6} y={H - 2} className="fomo-axis" textAnchor="end">
        {md(s.date)}
      </text>
    </svg>
  );
}

function md(d: string) {
  return `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
}

/**
 * 국장·미장 공포·탐욕 지수 추정. 전체가 기본이고 오른쪽 단추로 반도체를 고른다(2026-11-24 SK: 자동 전환 없이).
 * 계산 방법은 아래 설명 글(NightContent)에 접어 두었다.
 */
export function FearGreed() {
  const [semi, setSemi] = useState(false);
  if (!D?.kr?.all || !D?.us?.all) return null;
  const k = semi ? "semi" : "all";
  const kind = semi ? "반도체" : "전체";
  return (
    <section className="card fg" data-cap="fg" data-cap-label="공포·탐욕 지수">
      <div className="fg-top">
        <h2 className="fg-title">
          공포·탐욕 지수 <span className="muted">자체 추정</span>
        </h2>
        <span className="fg-kind" role="group" aria-label="전체·반도체">
          {(["all", "semi"] as const).map((x) => (
            <button
              key={x}
              type="button"
              className={k === x ? "on" : ""}
              aria-pressed={k === x}
              onClick={() => setSemi(x === "semi")}
            >
              {x === "all" ? "전체" : "반도체"}
            </button>
          ))}
        </span>
      </div>
      <div className="fg-grid">
        <Panel name="국장" s={D.kr[k]} kind={kind} />
        <Panel name="미장" s={D.us[k]} kind={kind} />
      </div>
      {FOMO_VISIBLE && F?.kr && <Fomo s={F.kr} />}
    </section>
  );
}
