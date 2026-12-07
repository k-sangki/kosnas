import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { Wall } from "@/components/Wall";
import { pageMeta } from "@/lib/seo";

// 첫 화면 '오늘의 한마디'의 '더 보기' — 최근 100개. 검색에는 싣지 않는다(사이트맵 제외, noindex).
export const metadata: Metadata = {
  ...pageMeta({
    title: "오늘의 한마디 | 코스나스",
    description: "오늘 시장에 대한 투자자들의 짧은 한마디를 모아 봅니다.",
    path: "/talk",
  }),
  robots: { index: false, follow: true },
};

export default function Talk() {
  return (
    <div className="shell">
      <SiteHeader />
      <main className="stack">
        <h1 className="sr-only">오늘의 한마디</h1>
        <Wall full />
      </main>
      <SiteFooter />
    </div>
  );
}
