"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { SLOTS, kstStamp, latestBrief, newerBrief, type Brief } from "@/lib/brief";

/**
 * 시장 요약 카드 뉴스(2026-12-09·14 SK): 색 카드 3~4장을 옆으로 넘긴다.
 * 2026-12-14 SK 수정: 머리줄은 날짜·시각과 '모음'만(아침/저녁 이름 없음), 카드는 제목 옆에 1/3,
 * 설명은 한 줄 + …(누르면 펼침). PC는 손가락으로 밀 수 없어 ‹ › 단추로 넘긴다.
 * 내용은 지수 기록이 아니라 지난밤·주말에 있었던 일 중 앞으로 볼 것(SK 기준).
 */
export function BriefCards({ brief: initial = latestBrief }: { brief?: Brief | null }) {
  const [open, setOpen] = useState(false);
  const brief = useLatestBrief(initial);
  const row = useRef<HTMLDivElement>(null);
  if (!brief || !brief.cards.length) return null;
  const n = brief.cards.length;
  const step = (dir: number) => {
    const el = row.current;
    const card = el?.querySelector<HTMLElement>(".brief-card");
    if (el && card) el.scrollBy({ left: dir * (card.offsetWidth + 10), behavior: "smooth" });
  };
  return (
    // 캡처 공유(2026-12-15 SK): 카드 고르기의 '요약 카드' — 처음엔 빠져 있고, 고르면 색 카드에 제목만 세로로 쌓는다
    <section className="card brief" aria-label={SLOTS[brief.slot].name} data-cap="brief" data-cap-label="카드뉴스">
      <div className="brief-top">
        <h2 className="sr-only">시장 요약</h2>
        <span className="brief-at">{kstStamp(brief.at)}</span>
        <span className="brief-nav" aria-hidden="false">
          <button type="button" aria-label="이전 카드" onClick={() => step(-1)}>
            ‹
          </button>
          <button type="button" aria-label="다음 카드" onClick={() => step(1)}>
            ›
          </button>
        </span>
        <Link href="/brief" className="brief-more">
          모음 ›
        </Link>
      </div>
      <div className="brief-row" ref={row}>
        {brief.cards.map((c, i) => (
          <article
            className={`brief-card g${i % 4}${open ? " open" : ""}`}
            key={i}
            onClick={() => setOpen((v) => !v)}
          >
            <div className="brief-head">
              <h3>{c.head}</h3>
              <span className="brief-no">
                {i + 1}/{n}
              </span>
            </div>
            <p>{c.body}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

/**
 * 화면이 열릴 때·앱으로 돌아올 때 /api/brief 로 최신 묶음을 다시 받는다(2026-12-22 SK: 새로고침해도 안 바뀌고 앱을 꺼야 바뀜).
 * 홈 화면 앱은 HTML·JS를 제 캐시에서 다시 쓸 수 있어 빌드 때 넣은 묶음만으로는 늦다. 더 늦게 쓴 묶음일 때만 바꾼다.
 */
function useLatestBrief(initial: Brief | null) {
  const [brief, setBrief] = useState(initial);
  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch("/api/brief", { cache: "no-store" })
        .then((r) => (r.ok ? (r.json() as Promise<{ brief: Brief | null }>) : null))
        .then((d) => {
          const b = d?.brief;
          if (alive && b?.cards?.length) setBrief((cur) => (!cur || newerBrief(b, cur) ? b : cur));
        })
        .catch(() => undefined);
    const onShow = () => {
      if (document.visibilityState === "visible") void load();
    };
    void load();
    document.addEventListener("visibilitychange", onShow);
    window.addEventListener("pageshow", onShow);
    return () => {
      alive = false;
      document.removeEventListener("visibilitychange", onShow);
      window.removeEventListener("pageshow", onShow);
    };
  }, []);
  return brief;
}
