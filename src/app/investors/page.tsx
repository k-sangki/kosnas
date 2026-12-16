import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import { ArkTrades, RecentMoves } from "@/components/Investors";
import { SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { DATA } from "@/lib/investors";
import { InvestorList } from "@/components/Investors13F";
import { TestBand } from "@/components/TestBand";
import { INVESTORS } from "@/lib/investors13f";

export const metadata: Metadata = pageMeta({
  title: "유명 투자자 포트폴리오 - 워런 버핏·캐시 우드·마이클 버리 보유 종목과 최근 매매",
  description: `워런 버핏, 캐시 우드, 마이클 버리, 레이 달리오 등 유명 투자자 ${INVESTORS.length}명의 13F 포트폴리오 비중을 파이차트로, 최근 30일 지분 공시(13D·13G)·매매 공시(Form 4)와 ARK 펀드의 매일 매매까지 정리했습니다.`,
  keywords: [
    "유명 투자자 포트폴리오",
    "워런버핏 포트폴리오",
    "워런 버핏 포트폴리오",
    "버핏 포트폴리오",
    "캐시우드 포트폴리오",
    "마이클버리 포트폴리오",
    "헤지펀드 포트폴리오",
    "13F",
    "버핏 매수",
    "캐시 우드 매매",
    "ARK 매매",
    "13D",
    "13G",
    "Form 4",
  ],
  path: "/investors",
});

export default function InvestorsPage() {
  return (
    <div className="shell">
      <SiteHeader active="us" />
      <main className="stack">
        <h1 className="page-title">유명 투자자 포트폴리오와 최근 매매</h1>
        <p className="lead">
          유명 투자자 {DATA.investors.length}명이 최근 {DATA.window}일 동안 미국 증권거래위원회(SEC)에 낸 지분·매매 공시와, 캐시 우드의 ARK 펀드가 매일 공개하는
          보유 내역에서 찾은 매매입니다. 맨 위 포트폴리오는 투자자를 누르면 비중 파이차트가 펼쳐지고, 매매 줄을 누르면 SEC 원문이 열립니다.
        </p>
        <InvestorList />
        <TestBand />
        <RecentMoves />
        <div id="ark">
          <ArkTrades />
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
