import { AdSlot } from "./AdSlot";
import { AD_SLOTS } from "@/lib/ad-slots";
import { CaptureArea } from "./CaptureArea";
import { ArkTrades, RecentMoves } from "./Investors";
import { InvestorList, SectorFlows } from "./Investors13F";
import { MarketContent } from "./MarketPage";
import { UsBoard } from "./UsBoard";
import { UsSectors } from "./UsSectors";
import { US_ENABLED } from "@/lib/sectors";
import { INVESTORS } from "@/lib/investors13f";
import { BottomTabs } from "./BottomTabs";
import { UsStockList, type UsStockRow } from "./UsStocks";
import {
  US_STOCKS,
  famousTotal,
  capShares,
  firstFiling,
  holdersOf,
  logoOf,
  pctText,
  periodLabel,
} from "@/lib/us-stocks";

/** 미장 본문(/us). 위에 실시간 차트를 고정하고, 하단탭으로 종목(13F 기관 보유, 기본)·섹터·유명 투자자를 나눈다 */
export function UsContent() {
  const rows: UsStockRow[] = US_STOCKS.map((s) => {
    const f = famousTotal(s.ticker);
    return {
      ticker: s.ticker,
      slug: s.slug,
      ko: s.ko,
      logo: logoOf(s),
      famous: f.count,
      famousPct: f.pct != null ? pctText(f.pct) : null,
      pending: firstFiling(s)?.open ?? null,
      capShares: capShares(s),
      refPrice: holdersOf(s.ticker)?.price ?? null,
      famousPctNum: f.pct,
    };
  });
  const stocks = (
    <>
      <h2 className="page-title">미국 종목 · 어떤 기관이 가지고 있을까</h2>
      <section className="card">
        <UsStockList rows={rows} />
      </section>
      <p className="muted small-note us-list-note">
        버핏·캐시 우드 같은 유명 투자자 {INVESTORS.length}명이 {periodLabel()} 말 13F로 신고한
        보유를 종목별로 모았습니다. 오른쪽은 유명 투자자 몇 명이 가졌고, 합치면
        회사 지분의 몇 %인지입니다. 종목을 누르면 투자자별 보유와 가장 많이 가진
        기관 20곳이 나옵니다.
      </p>
    </>
  );
  const sector = US_ENABLED ? <MarketContent market="us" /> : <UsSectors />;
  const investors = (
    <>
      <InvestorList />
      <CaptureArea
        name="us-investors"
        heading="유명 투자자 최근 30일 매매"
        title="유명 투자자 최근 30일 매매"
        url="https://kosnas.com/us#investors"
        foot="SEC 공시·ARK 공개 보유 내역으로 정리한 참고 자료입니다"
        dock
      >
        <RecentMoves />
        <ArkTrades />
      </CaptureArea>
      <SectorFlows />
    </>
  );
  return (
    <>
      <h1 className="sr-only">
        미국 증시 실시간 현황 · 종목별 기관 보유 · 섹터 · 유명 투자자
      </h1>
      {/* S&P 500·나스닥 100 실시간 차트는 탭과 상관없이 위에 고정(2026-12-15 SK: 실시간 탭을 없애고 종목을 기본으로) */}
      <div className="us-pin">
        <UsBoard />
      </div>
      {!US_ENABLED && <AdSlot slot={AD_SLOTS.board} />}
      <BottomTabs
        label="미장 화면"
        tabs={[
          { id: "stocks", name: "종목", icon: "list", panel: stocks },
          { id: "sector", name: "섹터", icon: "grid", panel: sector },
          {
            id: "investors",
            name: "유명 투자자",
            icon: "pie",
            panel: investors,
          },
        ]}
      />
    </>
  );
}
