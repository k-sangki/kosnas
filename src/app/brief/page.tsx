import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { archive, briefDays } from "@/lib/brief-archive";
import { SLOTS, dayName, kstHm } from "@/lib/brief";
import { pageMeta } from "@/lib/seo";

// 첫 화면 시장 요약 카드의 '모음 ›' — 지난 요약을 날짜별로 쌓는다(2026-12-09 SK). 최근 60일만 그린다.
// 모인 요약이 없을 때는 사이트맵에서도 빼고 검색 색인도 막아 빈 페이지 색인을 피한다(2026-12-14 진단).
export const metadata: Metadata = {
  ...pageMeta({
    title: "시장 요약 모음 - 지난밤·오늘 볼 것",
    description: "미국 증시와 국내 증시에서 지난밤과 주말에 있었던 일 중 앞으로 볼 것을 날마다 짧게 정리해 모았습니다.",
    path: "/brief",
  }),
  ...(archive.length === 0 ? { robots: { index: false, follow: true } } : {}),
};

export default function BriefArchive() {
  const days = briefDays.slice(0, 60);
  return (
    <div className="shell">
      <SiteHeader />
      <main className="stack">
        <h1 className="page-title">시장 요약 모음</h1>
        <p className="muted">
          지난밤·주말에 있었던 일 중 앞으로 볼 것을 날마다 정리합니다. 특정 종목의 매수·매도를 권하지 않습니다.
        </p>
        {days.length === 0 && <p className="muted">아직 모인 요약이 없어요.</p>}
        {days.map(({ date, list }) => (
          <section className="card brief-day" key={date}>
            <h2>{dayName(date)}</h2>
            {list.map((b) => (
              <div className="brief-day-item" key={b.id}>
                <h3>
                  {SLOTS[b.slot].name} <small>{kstHm(b.at)}</small>
                </h3>
                <ol>
                  {b.cards.map((c, i) => (
                    <li key={i}>
                      <b>{c.head}</b>
                      <p>{c.body}</p>
                    </li>
                  ))}
                </ol>
                {b.links && b.links.length > 0 && (
                  <p className="brief-day-links">
                    참고:{" "}
                    {b.links.map((l, i) => (
                      <span key={l.url}>
                        {i > 0 && " · "}
                        <a href={l.url} target="_blank" rel="noopener nofollow">
                          {l.title}
                        </a>{" "}
                        <small>{l.source}</small>
                      </span>
                    ))}
                  </p>
                )}
              </div>
            ))}
          </section>
        ))}
        <p>
          <Link href="/">← 대시보드로</Link>
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}
