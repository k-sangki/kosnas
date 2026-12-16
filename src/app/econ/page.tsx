import type { Metadata } from "next";
import { SITE_URL } from "@/app/layout";
import { EconBoard } from "@/components/EconBoard";
import { JsonLd } from "@/components/JsonLd";
import { econUpdated } from "@/lib/econ-pages";
import { SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { breadcrumbLd, pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "경제지표 예상치와 결과 - CPI·FOMC·고용·PCE 예상 부합·상회·하회",
  description:
    "미국 소비자물가(CPI)·근원물가, FOMC 기준금리와 점도표, 고용보고서·실업수당 청구, PCE·PPI, 소매판매, 소비자심리, ISM, GDP와 한국은행·ECB·일본은행 금리 결정의 시장 예상치와 직전 값을 발표 전에 보여 주고, 발표 뒤에는 실제 값이 예상에 부합했는지 상회·하회했는지 한눈에 보여 줍니다. 큰 기업 실적의 예상 EPS와 결과도 함께 정리합니다.",
  keywords: [
    "CPI 예상치",
    "근원 CPI 예상",
    "FOMC 점도표",
    "미국 고용보고서 예상",
    "비농업 고용 예상",
    "PCE 예상치",
    "경제지표 발표 일정",
    "경제지표 예상 결과",
    "실업수당 청구건수",
    "미국 소매판매 예상",
    "실적 발표 예상 EPS",
  ],
  path: "/econ",
});

export default function EconPage() {
  return (
    <div className="shell">
      <SiteHeader />
      <main className="stack">
        <JsonLd data={breadcrumbLd(SITE_URL, [["경제지표 예상과 결과", "/econ"]])} />
        <h1 className="page-title">📊 경제지표 예상과 결과</h1>
        <p className="lead">
          발표 전에는 시장 예상치(Nasdaq 경제달력 기준)를, 발표 뒤에는 실제 값이 예상에 부합했는지 보여 줍니다. 시각은 모두 한국 시각(KST)이며 기본 자료는{" "}
          {econUpdated.replace("T", " ").slice(0, 16)} 기준입니다.
        </p>
        <EconBoard />
      </main>
      <SiteFooter />
    </div>
  );
}
