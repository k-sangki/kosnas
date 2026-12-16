import type { Metadata } from "next";
import { SITE_URL } from "@/app/layout";
import { InvestTest } from "@/components/InvestTest";
import { JsonLd } from "@/components/JsonLd";
import { SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { breadcrumbLd, pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "투자 성향 테스트 - 나는 어떤 투자 대가와 닮았을까",
  description:
    "12문항 1분 투자 성향 테스트. 워런 버핏·캐시 우드·마이클 버리·레이 달리오 등 투자 대가 8명 중 나와 가장 닮은 사람과 닮은 비중을 %로 보여 주고, 결과 카드를 캡처해 공유할 수 있습니다.",
  keywords: [
    "투자 성향 테스트",
    "주식 성향 테스트",
    "투자 MBTI",
    "주식 MBTI",
    "투자 유형 테스트",
    "워런 버핏",
    "캐시 우드",
  ],
  path: "/test",
});

export default function TestPage() {
  return (
    <div className="shell">
      <SiteHeader />
      <main className="stack">
        <JsonLd
          data={breadcrumbLd(SITE_URL, [["투자 성향 테스트", "/test"]])}
        />
        <InvestTest />
      </main>
      <SiteFooter />
    </div>
  );
}
