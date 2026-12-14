import type { Metadata } from "next";
import { NightContent } from "@/components/NightContent";
import { SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "코스피200 야간선물 실시간 추정 · 야간 차트와 등락률",
  description:
    "코스피200 야간선물(야선) 실시간 추정값과 시간대별 야간 차트를 15:45부터 다음 날 09:00까지 제공합니다. 주간 종가·기준가 대비 등락률, 06:00 야간 마감 값, KR200·EWY 계산 방식과 한국거래소(KRX) 공식 시세와의 차이까지 한눈에 확인하세요.",
  keywords: ["코스피200 야간선물 실시간 추정", "코스피 야간선물", "코스피 야간선물 실시간", "코스피 야간선물 차트", "코스피200 야간선물", "코스피200야간선물", "코스피야간선물", "야간선물", "야간선물 실시간", "야간선물 등락률", "야선", "코스피 야선", "야간 선물", "야간선물 지수", "코스피 선물"],
  path: "/night",
});

export default function Night() {
  return (
    <div className="shell">
      <SiteHeader active="night" />
      <main className="stack">
        <NightContent page="night" />
      </main>
      <SiteFooter />
    </div>
  );
}
