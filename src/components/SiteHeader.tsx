import Link from "next/link";
import { Logo } from "./Logo";
import { ThemeToggle } from "./ThemeToggle";
import { TAB_NAME } from "@/lib/session";
import { KrFlag } from "./KrFlag";
import { UsFlag } from "./UsFlag";
import { HeaderClock } from "./HeaderClock";

export function SiteHeader({
  active,
}: {
  active?: "kr" | "us" | "night" | "guide" | "screener" | "schedule";
}) {
  // 국장·미장은 '시장' 탭 하나로 묶고 그 안에서 다시 나눈다(2026-12-14 SK)
  const market = active === "kr" || active === "us";
  return (
    <>
      <header className="topbar">
        <Link href="/" aria-label="코스나스 홈" className="brand">
          <Logo />
        </Link>
        <HeaderClock />
        <nav className="top-nav">
          <Link href="/" aria-current={active === "night" ? "page" : undefined}>
            {TAB_NAME.night}
          </Link>
          <Link href="/kr" aria-current={market ? "page" : undefined}>
            시장
          </Link>
          <Link
            href="/kr/screener"
            aria-current={active === "screener" ? "page" : undefined}
            className="top-nav-scr"
            aria-label="종목 조건검색"
          >
            <KrFlag />
            <span>조건검색</span>
          </Link>
          <Link href="/guide" aria-current={active === "guide" ? "page" : undefined}>
            가이드
          </Link>
        </nav>
        <ThemeToggle />
      </header>
      {market && (
        <nav className="mkt-switch" aria-label="시장 고르기">
          {(["kr", "us"] as const).map((t) => (
            <Link key={t} href={`/${t}`} aria-current={active === t ? "page" : undefined}>
              {t === "kr" ? <KrFlag /> : <UsFlag />}
              {TAB_NAME[t]}
            </Link>
          ))}
        </nav>
      )}
    </>
  );
}

export function SiteFooter() {
  return (
    <footer className="foot">
      <p>
        KosNas는 코스피·코스닥 시장의 섹터 흐름을 정리해 보여주는 정보
        서비스입니다. 섹터 강도·상대강도·시장 폭은 금융위원회
        주식시세정보(공공데이터포털)로 직접 계산한 값이고, 업종은 DART
        기업개황의 표준산업분류를 바탕으로 나눴습니다. 종목 종가와 차트도 같은
        금융위원회 시세로 그립니다. 야간 코스피와 미장 흐름은
        Hyperliquid(trade.xyz) 무기한선물 시세로 계산한 참고값입니다. 특정
        종목의 매수·매도를 권하지 않으며 투자 판단과 그 결과의 책임은 이용자
        본인에게 있습니다.
      </p>
      <nav className="foot-links" aria-label="사이트 안내 및 정책">
        <Link href="/about">소개</Link>
        <Link href="/terms">이용약관</Link>
        <Link href="/privacy">개인정보처리방침</Link>
        <Link href="/contact">문의</Link>
        <Link href="/updates">업데이트 기록</Link>
      </nav>
      <p>© KosNas</p>
    </footer>
  );
}
