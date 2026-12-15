import type { Metadata } from "next";
import { JsonLd } from "@/components/JsonLd";
import { breadcrumbLd, pageMeta } from "@/lib/seo";
import { SITE_URL } from "@/app/layout";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Holdings, QuarterChanges, Sold } from "@/components/Investors13F";
import { SiteFooter, SiteHeader } from "@/components/SiteHeader";
import {
  INVESTORS,
  STALE_NOTE,
  findInvestor,
  mainPeriod,
  multiClassSummary,
  pieSlices,
  quarter,
  secFilingUrl,
  topConcentration,
  topText,
  usd,
  DECEASED,
  personName,
} from "@/lib/investors13f";
import { koName } from "@/lib/ko-names";
import { PieChart } from "@/components/PieChart";
import { INVESTOR_NOTES } from "@/lib/investor-notes";
import { Fold } from "@/components/Fold";

export const dynamicParams = false;

export function generateStaticParams() {
  return INVESTORS.map((i) => ({ id: i.id }));
}

export async function generateMetadata({ params }: PageProps<"/investors/[id]">): Promise<Metadata> {
  const inv = findInvestor((await params).id);
  if (!inv) return {};
  const q = quarter(inv.period);
  const short = inv.person.split(" ").pop() ?? inv.person;
  const solid = inv.person.replace(/\s/g, "");
  return pageMeta({
    title: `${inv.person} 포트폴리오 - ${q} 보유 종목·비중`,
    description: `${inv.person}(${inv.firm}) ${q} 말 포트폴리오: ${topText(inv, 5)}. 보유 종목 ${inv.count}개의 비중을 파이차트로 보고, 이번 분기 새로 산 종목 ${inv.new_count}개·모두 판 종목 ${inv.sold_count}개까지 정리했습니다.`,
    keywords: [
      `${inv.person} 포트폴리오`,
      `${solid} 포트폴리오`,
      `${short} 포트폴리오`,
      `${inv.firm} 포트폴리오`,
      `${inv.person} 보유 종목`,
      `${short} 보유 종목`,
      `${short} 매수 종목`,
      `${inv.person} 13F`,
      `${inv.firm} 13F`,
      "13F",
      "유명 투자자 포트폴리오",
    ],
    path: `/investors/${inv.id}`,
  });
}

export default async function InvestorPage({ params }: PageProps<"/investors/[id]">) {
  const inv = findInvestor((await params).id);
  if (!inv) notFound();
  const note = INVESTOR_NOTES[inv.id];
  const top5 = topConcentration(inv, 5);
  const multi = multiClassSummary(inv);
  const totalChg = inv.prev_total && inv.prev_total > 0 ? (inv.total / inv.prev_total - 1) * 100 : null;
  const filingUrl = secFilingUrl(inv.cik, inv.accession);

  return (
    <div className="shell">
      <SiteHeader active="us" />
      <main className="stack">
        <JsonLd
          data={breadcrumbLd(SITE_URL, [
            ["유명 투자자", "/investors"],
            [`${inv.person} 포트폴리오`, `/investors/${inv.id}`],
          ])}
        />
        <p className="muted">
          <Link href="/investors">← 유명 투자자 포트폴리오</Link>
        </p>
        <h1 className="page-title">{personName(inv)} 포트폴리오</h1>
        {DECEASED[inv.id] && <p className="muted small-note">{DECEASED[inv.id]}</p>}
        <p className="lead">
          {inv.person}({inv.firm})의 {quarter(inv.period)} 말 미국 주식 포트폴리오입니다. 보유 종목은 {inv.count}개이고, 비중 상위는{" "}
          {`${topText(inv, 5)}입니다.`}
        </p>
        {inv.period !== mainPeriod() && STALE_NOTE[inv.id] && <p className="small-note inv-stale">{STALE_NOTE[inv.id]}</p>}
        <section className="card">
          <h2 className="card-title">
            포트폴리오 비중 <span className="muted">{quarter(inv.period)} 말 · 1% 미만은 기타</span>
          </h2>
          <PieChart slices={pieSlices(inv)} label={`${inv.person} 포트폴리오 비중`} />
          {multi.length > 0 && (
            <p className="small-note muted">
              복수 주식 클래스 합산:{" "}
              {multi
                .map(
                  (m) =>
                    `${m.company} 총 ${m.totalWeight.toFixed(1)}% (${m.items
                      .map((x) => `${koName(x.ticker, x.name)} ${x.weight?.toFixed(1)}%`)
                      .join(" + ")})`,
                )
                .join(" · ")}
            </p>
          )}
        </section>
        {note && (
          <section className="card seo-text">
            <Fold title={`${inv.person}, 어떤 투자자인가`}>
              <p>{note.who}</p>
              <p>{note.read}</p>
            </Fold>
          </section>
        )}
        <section className="card">
          <dl className="inv-facts">
            <div>
              <dt>운용사</dt>
              <dd>{inv.firm}</dd>
            </div>
            <div>
              <dt>기준 분기 · 제출일</dt>
              <dd>
                {quarter(inv.period)} 말 ({inv.filed} 신고)
              </dd>
            </div>
            <div>
              <dt>신고 주식 총액</dt>
              <dd>
                {usd(inv.total)}
                {totalChg != null && (
                  <small className={totalChg >= 0 ? "up" : "down"}>
                    {" "}
                    ({totalChg >= 0 ? "+" : ""}
                    {totalChg.toFixed(1)}%)
                  </small>
                )}
              </dd>
            </div>
            <div>
              <dt>종목 수 · 상위 5종목 집중도</dt>
              <dd>
                {inv.count}개 · 상위 5종목 {top5.toFixed(1)}%
              </dd>
            </div>
          </dl>
          <p className="small-note muted">
            <a href={filingUrl} target="_blank" rel="noopener noreferrer" className="inline-link">
              SEC EDGAR 원본 13F 공시 보기 ({inv.sec_name})
            </a>
            {inv.prev_period && ` · 변화는 ${quarter(inv.prev_period)} 말 대비`}. 신규 {inv.new_count} · 추가 {inv.add_count} · 축소 {inv.reduce_count} · 전량 매도{" "}
            {inv.sold_count}
          </p>
        </section>
        <QuarterChanges inv={inv} />
        <Holdings inv={inv} />
        <Sold inv={inv} />
        <p className="small-note muted">
          <a href="https://www.sec.gov/divisions/investment/13ffaq" target="_blank" rel="noopener noreferrer" className="inline-link">
            미국 SEC Form 13F
          </a>{" "}
          보고서는 분기 말 기준 미국 상장 주식(13F 대상 유가증권) 보유 내역만 담으며, 분기 종료 후 최대 45일의 공시 시차가 있습니다. 미국 외 거래소 상장 주식, 현금·채권, 공매도 포지션은 포함되지 않습니다. 공시 읽는 법은{" "}
          <Link href="/guide/13f">13F 공시 해석 가이드</Link>, 전체 투자자 비교와 최근 매매는{" "}
          <Link href="/investors">유명 투자자 포트폴리오</Link>, 나와 닮은 투자 대가 찾기는{" "}
          <Link href="/test">투자 성향 테스트</Link>에서 볼 수 있습니다. 특정 종목의 매수·매도를 권하지 않습니다.
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}
