import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/JsonLd";
import { KrFlag } from "@/components/KrFlag";
import { Screener } from "@/components/Screener";
import { SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { SITE_URL } from "@/app/layout";
import { breadcrumbLd, pageMeta } from "@/lib/seo";
import { krSectorNames } from "@/lib/screen-data";
import { SCREENS } from "@/lib/screens";

/** 국장 종목 검색(스크리너). 미장은 아직 없다 */
export const dynamicParams = false;

export function generateStaticParams() {
  return [{ market: "kr" }];
}

export async function generateMetadata(): Promise<Metadata> {
  return pageMeta({
    title:
      "종목 조건검색 - 코스피·코스닥 주식 스크리너(상대강도·신고가·등락률)",
    description:
      "코스피·코스닥 보통주를 이름·초성으로 찾고, 상대강도(RS)·추세 템플릿(이동평균 정배열)·영업이익 흑자·거래량 급증·52주 신고가·섹터 조건으로 걸러 보는 무료 주식 스크리너. 매일 장 마감 자료로 갱신합니다.",
    keywords: [
      "주식 스크리너",
      "국장 스크리너",
      "종목 검색",
      "종목 스크리너",
      "코스피 스크리너",
      "코스닥 스크리너",
      "조건 검색",
      "상대강도",
      "RS 순위",
      "추세 템플릿",
      "미너비니",
      "이동평균 정배열",
      "흑자 종목",
      "거래량 급증 종목",
    ],
    path: "/kr/screener",
  });
}

export default async function ScreenerPage({
  params,
}: PageProps<"/[market]/screener">) {
  const { market } = await params;
  if (market !== "kr") notFound();
  return (
    <div className="shell">
      <SiteHeader active="screener" />
      <main className="stack">
        <JsonLd
          data={breadcrumbLd(SITE_URL, [["종목 조건검색", "/kr/screener"]])}
        />
        <h1 className="page-title page-title-flag">
          종목 조건검색 <KrFlag className="kr-flag kr-flag-lg" />
        </h1>
        <p className="lead">
          코스피·코스닥 보통주를 이름으로 찾거나 기본 필터·추세
          템플릿·실적·거래량·상대강도·섹터 조건으로 걸러 봅니다. 종목을 누르면
          차트가 열립니다.
        </p>
        <Screener sectors={krSectorNames()} />
        <section className="card">
          <h2 className="card-title">자주 보는 조건</h2>
          <ul className="guide-links">
            {SCREENS.map((s) => (
              <li key={s.slug}>
                <Link href={`/kr/screener/${s.slug}`}>{s.h1}</Link>
              </li>
            ))}
          </ul>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
