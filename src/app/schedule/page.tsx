import type { Metadata } from "next";
import Link from "next/link";
import { SITE_URL } from "@/app/layout";
import { JsonLd } from "@/components/JsonLd";
import { ScheduleBoard } from "@/components/ScheduleBoard";
import { SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { breadcrumbLd, pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "주식 주요일정 - 이번 주 배당 막차·공모주 청약·권리락·FOMC·CPI",
  description:
    "국장과 미장의 이번 주·다음 주 주요일정. 배당을 받으려면 언제까지 사야 하는지(배당 막차), 무상증자 권리락, 공모주 청약 일정과 주관 증권사, 옵션 만기일, 휴장일, 미국 FOMC·소비자물가(CPI)·실적 발표를 한국 시각으로 정리합니다. 매일 DART 공시로 갱신합니다.",
  keywords: [
    "주식 일정",
    "증시 일정",
    "배당 막차",
    "배당락일",
    "배당 기준일",
    "공모주 청약 일정",
    "공모주 일정",
    "무상증자 권리락",
    "옵션 만기일",
    "FOMC 일정",
    "CPI 발표일",
    "미국 증시 일정",
    "증시 캘린더",
  ],
  path: "/schedule",
});

export default function SchedulePage() {
  return (
    <div className="shell">
      <SiteHeader />
      <main className="stack">
        <JsonLd data={breadcrumbLd(SITE_URL, [["주요일정", "/schedule"]])} />
        <h1 className="page-title">📅 주요일정</h1>
        <p className="lead">
          이번 주와 다음 주에 챙길 날짜만 모았습니다. 일정을 누르면 근거 공시가
          열립니다. CPI·FOMC·고용 같은 경제지표의 예상치와 결과는{" "}
          <Link href="/econ">경제지표 예상과 결과</Link>에 있습니다.
        </p>
        <ScheduleBoard />
      </main>
      <SiteFooter />
    </div>
  );
}
