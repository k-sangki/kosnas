import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { SiteLinks } from "@/components/SiteLinks";
import { openEarn, openEcon } from "@/lib/econ-pages";
import { GUIDES, type Guide } from "@/lib/guides";
import { THEMES } from "@/lib/themes";

export const metadata: Metadata = pageMeta({
  title: "주식 지표 읽는 법 가이드 - 섹터 순환매·상대강도(RS)·야간선물·VIX",
  description:
    "코스나스 대시보드·조건검색·미국장 개장시간·경제지표·공시 보는 법부터 코스피 야간선물 추정, 국내 섹터 순환과 상대강도(RS), 금리·환율·유가·VIX, SEC 13F 공시까지 주제별로 정리한 금융 가이드 모음입니다.",
  path: "/guide",
});

const GROUPS: { title: string; desc: string; slugs: string[] }[] = [
  {
    title: "코스나스 화면 안내 · 사용법",
    desc: "대시보드 카드·국장 FOMO 지수, 국내 섹터 표·순환매 지도, 미국증시 개장시간, 조건검색·경제지표·일정·투자자 공시 보는 법",
    slugs: [
      "kosnas-dashboard",
      "sector-table-guide",
      "us-market-hours",
      "screener-guide",
      "econ-calendar-guide",
      "schedule-guide",
      "investor-filings",
    ],
  },
  {
    title: "야간선물 · 해외 시세",
    desc: "국내 장 마감 뒤 코스피200 추정 원리와 24시간 해외 선물·반도체 지수 읽는 법",
    slugs: [
      "night-estimate",
      "ewy-kospi",
      "perpetual-futures",
      "us-sector-map",
      "philadelphia-semiconductor-index",
      "vix",
    ],
  },
  {
    title: "국내 섹터 순환 · 지표 분석",
    desc: "순환매 네 칸 지도, 상대강도(RS), 시장 폭, 거래대금과 이동평균선 해석 기준",
    slugs: [
      "sector-rotation",
      "quadrant",
      "move-strength",
      "relative-strength",
      "leaders",
      "leader-candidates",
      "breadth",
      "industry",
      "acceleration",
      "money-flow",
      "down-days",
      "52-week-high",
      "market-cap",
      "moving-average",
      "volume-vs-trading-value",
    ],
  },
  {
    title: "거시경제 · 금리 · 환율 · 원자재",
    desc: "원/달러, 달러 인덱스(DXY), 미국 국채 금리, 국제유가가 국내외 증시에 미치는 영향",
    slugs: ["usd-krw-kospi", "dollar-index", "us-10-year-yield", "wti-brent-oil"],
  },
  {
    title: "공시 · 투자자 · 시장 제도",
    desc: "유명 투자자 13F 공시 해석과 만기일·배당락·서킷브레이커 등 핵심 시장 제도",
    slugs: ["13f", "expiry-day", "dividend-record-date", "circuit-breaker-sidecar"],
  },
];

export default function GuideIndex() {
  const bySlug = new Map(GUIDES.map((g) => [g.slug, g]));
  const used = new Set<string>();
  const sections: { title: string; desc: string; items: Guide[] }[] = GROUPS.map((grp) => {
    const items = grp.slugs.map((s) => bySlug.get(s)).filter((g): g is Guide => {
      if (!g) return false;
      used.add(g.slug);
      return true;
    });
    return { title: grp.title, desc: grp.desc, items };
  }).filter((s) => s.items.length > 0);

  const rest = GUIDES.filter((g) => !used.has(g.slug));
  if (rest.length) {
    sections.push({ title: "기타 가이드", desc: "추가로 정리한 금융 지표 해설", items: rest });
  }

  return (
    <div className="shell">
      <SiteHeader active="guide" />
      <main className="stack">
        <h1 className="page-title">주식 지표 읽는 법 가이드</h1>
        <p className="lead">
          KosNas 각 화면의 사용법과 숫자가 무엇을 뜻하고 어떻게 계산하는지 주제별로 정리한 {GUIDES.length}편의 금융 정보 가이드입니다.
        </p>
        {sections.map((sec) => (
          <section key={sec.title} className="stack">
            <div>
              <h2 className="card-title">{sec.title}</h2>
              <p className="muted small-note">{sec.desc}</p>
            </div>
            {sec.items.map((g) => (
              <Link key={g.slug} href={`/guide/${g.slug}`} className="card guide-card">
                <h3 className="card-title">{g.title}</h3>
                <p className="muted">{g.description}</p>
              </Link>
            ))}
          </section>
        ))}
        <section className="card seo-text">
          <h2 className="card-title">전용 화면 바로가기</h2>
          <p className="muted small-note">
            핵심 시장 허브:{" "}
            <Link href="/">대시보드 홈</Link> ·{" "}
            <Link href="/night">코스피200 야간선물 실시간 추정</Link> ·{" "}
            <Link href="/kr">국내 증시</Link> ·{" "}
            <Link href="/us">미국 증시</Link> ·{" "}
            <Link href="/kr/screener">국내 조건검색</Link> ·{" "}
            <Link href="/econ">경제지표</Link> ·{" "}
            <Link href="/schedule">주요 일정</Link> ·{" "}
            <Link href="/investors">유명 투자자</Link> ·{" "}
            <Link href="/test">투자 성향 테스트</Link> ·{" "}
            <Link href="/brief">시장 요약</Link>
          </p>
          <p className="muted small-note">
            종목별 밤사이 가격:{" "}
            <Link href="/night/samsung-electronics">삼성전자 야간 시세</Link> ·{" "}
            <Link href="/night/sk-hynix">SK하이닉스 야간 시세</Link> ·{" "}
            <Link href="/weekend-oil">주말·실시간 유가(WTI)</Link>
          </p>
          <p className="muted small-note">
            테마 관련주·대장주:{" "}
            {THEMES.map((t, i) => (
              <span key={t.id}>
                {i > 0 && " · "}
                <Link href={`/kr/theme/${t.id}`}>{t.name} 관련주</Link>
              </span>
            ))}
          </p>
          <p className="muted small-note">
            경제지표별 예상과 결과:{" "}
            {openEcon.map((x, i) => (
              <span key={x.id}>
                {i > 0 && " · "}
                <Link href={`/econ/${x.id}`}>{x.short}</Link>
              </span>
            ))}
          </p>
          {openEarn.length > 0 && (
            <p className="muted small-note">
              주요 기업 실적:{" "}
              {openEarn.map((x, i) => (
                <span key={x.sym}>
                  {i > 0 && " · "}
                  <Link href={`/econ/earnings/${x.slug}`}>{x.name} 실적</Link>
                </span>
              ))}
            </p>
          )}
          <SiteLinks />
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
