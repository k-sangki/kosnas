"use client";

import Link from "next/link";
import { useState } from "react";
import { SLOTS, kstHm, latestBrief, type Brief } from "@/lib/brief";

/**
 * 시장 요약 카드 뉴스(2026-12-09·14 SK): 어두운 판 안에 색 카드 3~4장을 옆으로 넘긴다.
 * 판 높이 약 210px(휴대폰 화면 30% 안쪽) — 설명은 두 줄까지, 카드를 누르면 펼친다.
 * 내용은 지수 기록이 아니라 지난밤·주말에 있었던 일 중 앞으로 볼 것(SK 기준).
 */
export function BriefCards({ brief = latestBrief }: { brief?: Brief | null }) {
  const [open, setOpen] = useState<number | null>(null);
  if (!brief || !brief.cards.length) return null;
  const slot = SLOTS[brief.slot];
  const n = brief.cards.length;
  return (
    <section className="card brief" aria-label={slot.name}>
      <div className="brief-top">
        <span className="brief-pill">{slot.short}</span>
        <h2 className="brief-title">{slot.title}</h2>
        <span className="brief-at">{kstHm(brief.at)}</span>
        <Link href="/brief" className="brief-more">
          모음 ›
        </Link>
      </div>
      <div className="brief-row">
        {brief.cards.map((c, i) => (
          <article
            className={`brief-card g${i % 4}${open === i ? " open" : ""}`}
            key={i}
            onClick={() => setOpen(open === i ? null : i)}
          >
            <span className="brief-no">
              {i + 1}/{n}
            </span>
            <h3>{c.head}</h3>
            <p>{c.body}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
