import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SITE_URL } from "@/app/layout";
import { AdSlot } from "@/components/AdSlot";
import { AD_SLOTS } from "@/lib/ad-slots";
import { Fold } from "@/components/Fold";
import { JsonLd } from "@/components/JsonLd";
import { SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { ThemeStockBoard } from "@/components/ThemeStockBoard";
import { THEME_GUIDES } from "@/lib/theme-guides";
import { SiteLinks } from "@/components/SiteLinks";
import { asofPrefix, breadcrumbLd, datasetLd, pageMeta } from "@/lib/seo";
import { capText } from "@/lib/screens";
import { sectorData, signed } from "@/lib/sectors";
import {
  THEMES,
  findTheme,
  themeAsof,
  themeData,
  themeFaq,
  themeLabel,
  themeMarketRet,
  themeSeoTitle,
  themeSparkFrom,
  themeStats,
  valText,
  type ThemeStock,
} from "@/lib/themes";

/**
 * 테마 관련주 페이지(로봇·ESS·원전·양자컴퓨터 등). 업종 분류로는 흩어져 있는 종목을
 * '원전 관련주' 같은 검색어 하나에 맞춰 모은다. 자료가 바뀌면 다시 배포된다.
 */
export const dynamicParams = false;

export function generateStaticParams() {
  return THEMES.map((t) => ({ market: "kr", id: t.id }));
}

export async function generateMetadata({
  params,
}: PageProps<"/[market]/theme/[id]">): Promise<Metadata> {
  const { id } = await params;
  const t = findTheme(id);
  if (!t) return {};
  const { stocks } = themeData(t.id);
  const st = themeStats(stocks);
  const names = st.byCap.map((s) => s.name);
  return pageMeta({
    title: themeSeoTitle(t, stocks.length),
    description: `${asofPrefix(sectorData("kr").asof)}${t.name} 관련주 ${stocks.length}종목의 시가총액·거래대금·수익률 순위를 비교합니다. ${names.length ? `${names.join("·")} 등 ` : ""}종목별 관련 사업, 5·20·60일 등락률, 국내 시장 대비 상대성과, DART 영업이익 흑자 여부를 한 화면에서 확인하세요.`,
    keywords: [
      ...t.keywords,
      `${t.name} 주식`,
      `${t.name}주 시총 순위`,
      `${t.name} 시총 순위`,
      `${t.name}주 대장주`,
      ...names.map((n) => `${n} 주가`),
    ],
    path: `/kr/theme/${t.id}`,
  });
}

export default async function ThemePage({
  params,
}: PageProps<"/[market]/theme/[id]">) {
  const { market, id } = await params;
  const t = findTheme(id);
  if (market !== "kr" || !t) notFound();
  const { stocks, ret } = themeData(t.id);
  const st = themeStats(stocks);
  const faq = themeFaq(t);
  const [y, m, d] = themeAsof.split("-").map(Number);
  const others = THEMES.filter((o) => o.id !== t.id);
  const periods = ["5", "10", "20", "30", "60"] as const;

  return (
    <div className="shell">
      <SiteHeader active="kr" />
      <main className="stack">
        <JsonLd
          data={datasetLd(SITE_URL, {
            name: `${themeLabel(t)} 관련주·순위`,
            description: `사업 내용으로 고른 ${t.name} 관련주 ${stocks.length}종목의 시가총액, 거래대금, 기간별 등락률과 시장 대비 상대성과.`,
            path: `/kr/theme/${t.id}`,
            asof: themeAsof,
            keywords: t.keywords,
          })}
        />
        <JsonLd
          data={breadcrumbLd(SITE_URL, [
            ["국장 섹터 순환", "/kr"],
            [`${t.name} 관련주`, `/kr/theme/${t.id}`],
          ])}
        />
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: faq.map(([q, a]) => ({
              "@type": "Question",
              name: q,
              acceptedAnswer: { "@type": "Answer", text: a },
            })),
          }}
        />
        <Link href="/kr" className="back">
          ← 국장 섹터 순환
        </Link>
        <h1 className="page-title">{themeLabel(t)} 관련주 순위 {stocks.length}종목</h1>
        <p className="lead">
          {t.about} {y}년 {m}월 {d}일 종가 기준 {stocks.length}종목 가운데 오늘 상승 {st.upToday}종목·하락 {st.downToday}종목이며
          {ret["20"] != null ? `, 최근 20거래일 종목 단순 평균 등락률은 ${signed(ret["20"])}%` : ""}
          {ret["20"] != null && themeMarketRet["20"] != null
            ? `(국내 기본 종목 평균 대비 ${signed(ret["20"] - themeMarketRet["20"])}%p)`
            : ""}
          입니다.
        </p>

        <section className="card">
          <h2 className="card-title">
            기간별 테마 평균 등락률 및 시장 대비 상대성과{" "}
            <span className="muted">{themeAsof} 종가 · 단순 평균</span>
          </h2>
          <table className="ptable">
            <thead>
              <tr>
                <th>구분</th>
                {periods.map((p) => (
                  <th key={p}>{p}일</th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>{t.name} 테마</td>
                {periods.map((p) => (
                  <td key={p} className={(ret[p] ?? 0) >= 0 ? "up" : "down"}>
                    {signed(ret[p])}%
                  </td>
                ))}
              </tr>
              {periods.some((p) => themeMarketRet[p] != null) && (
                <tr>
                  <td className="muted">국내 평균 대비</td>
                  {periods.map((p) => {
                    const diff = ret[p] != null && themeMarketRet[p] != null ? ret[p]! - themeMarketRet[p]! : null;
                    return (
                      <td key={p} className={diff != null ? (diff >= 0 ? "up" : "down") : "muted"}>
                        {diff != null ? `${signed(diff)}%p` : "-"}
                      </td>
                    );
                  })}
                </tr>
              )}
            </tbody>
          </table>
          <p className="muted small-note">
            비교 기준은 같은 날 국내 기본 필터(시총·유동성) 통과 종목의 단순 평균 등락률입니다.
          </p>
        </section>

        {stocks.length > 0 && (
          <section className="card">
            <h2 className="card-title">
              기준별 상위 종목 비교 <span className="muted">&lsquo;대장주&rsquo;는 기준마다 다릅니다</span>
            </h2>
            <dl className="inv-facts theme-ranks">
              <div>
                <dt>시가총액 상위</dt>
                <dd>{st.byCap.map((s) => `${s.name}(${capText(s.capEok)})`).join(" · ")}</dd>
              </div>
              {st.byVal.length > 0 && (
                <div>
                  <dt>거래대금 상위 (20일 중앙값)</dt>
                  <dd>{st.byVal.map((s) => `${s.name}(${valText(s.medValEok)})`).join(" · ")}</dd>
                </div>
              )}
              {st.byRet20.length > 0 && (
                <div>
                  <dt>20일 수익률 상위</dt>
                  <dd>{st.byRet20.map((s) => `${s.name}(${signed(s.r["20"])}%)`).join(" · ")}</dd>
                </div>
              )}
              {st.top3CapShare != null && (
                <div>
                  <dt>상위 3종목 시총 편중도</dt>
                  <dd>
                    {st.top3CapShare.toFixed(1)}% ({st.byCap.map((s) => s.name).join("·")})
                  </dd>
                </div>
              )}
            </dl>
            <p className="muted small-note">
              시가총액이 큰 복합 대기업은 본업 비중이 커서 테마 뉴스와 다르게 움직일 수 있습니다. 시가총액·거래대금·수익률 순위와 종목별 관련 사업을 함께 비교하세요.
            </p>
          </section>
        )}

        <section className="card">
          <h2 className="card-title">
            {t.name} 관련주 종목별 비교{" "}
            <span className="muted">{stocks.length}종목 · 기준일 {themeAsof}</span>
          </h2>
          {stocks.length ? (
            <ThemeStockBoard stocks={stocks} from={themeSparkFrom} asof={themeAsof} />
          ) : (
            <p className="muted">지금은 자료가 없습니다.</p>
          )}
          <p className="muted small-note">
            종목 이름 아래는 관련 사업(편입 근거) · 시가총액 · 20일 거래대금 중앙값 · 최근 DART 영업이익 · 선택 기간 등락률 · 52주 고점 대비입니다. 종목을 누르면 차트가 열립니다.
          </p>
        </section>

        {stocks.length > 0 && (
          <section className="card seo-text">
            <h2 className="card-title">
              숫자로 본 {t.name} 관련주{" "}
              <span className="muted">{themeAsof} 종가</span>
            </h2>
            <p>{themeSummary(t.name, stocks)}</p>
          </section>
        )}

        <AdSlot slot={AD_SLOTS.sector} />
        <section className="card seo-text">
          {(THEME_GUIDES[t.id] ?? []).map(([title, paras]) => (
            <Fold key={title} title={title}>
              {paras.map((x) => (
                <p key={x.slice(0, 20)}>{x}</p>
              ))}
            </Fold>
          ))}
          <Fold title={`${t.name} 관련주는 무엇에 움직이나요`}>
            <p>{t.drivers}</p>
          </Fold>
          <Fold title="자주 묻는 질문">
            {faq.map(([q, a]) => (
              <div key={q}>
                <h3>{q}</h3>
                <p>{a}</p>
              </div>
            ))}
          </Fold>
          <Fold title="유의할 점 및 구성 기준">
            <p>
              관련주 목록은 코스나스가 사업보고서·공시에 기재된 사업 내용을 바탕으로 정리한 것이며 기준일은 {themeAsof}입니다. 빠진 종목이나 테마 매출 비중이 작은 종목이 포함될 수 있습니다. 숫자는 금융위원회 주식시세정보와 DART 주요계정으로 직접 계산한 참고 정보이며, 특정 종목의 매수·매도를 권하지 않습니다.
            </p>
          </Fold>
        </section>

        <section className="card">
          <h2 className="card-title">함께 보기</h2>
          <ul className="guide-links">
            {others.map((o) => (
              <li key={o.id}>
                <Link href={`/kr/theme/${o.id}`}>{o.name} 관련주</Link>
              </li>
            ))}
            {t.related.map(([name, path]) => (
              <li key={path}>
                <Link href={path}>{name}</Link>
              </li>
            ))}
            <li>
              <Link href="/kr/screener/market-cap">
                코스피·코스닥 시가총액 순위
              </Link>
            </li>
          </ul>
          <SiteLinks show={["sectors"]} />
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}

/** 그날 자료로 쓰는 한 문단(날마다 달라지는 고유 내용). 지나간 시세를 적을 뿐 권유하지 않는다 */
function themeSummary(name: string, stocks: ThemeStock[]) {
  const n = stocks.length;
  const st = themeStats(stocks);
  const up50 = stocks.filter((s) => s.above50).length;
  const r20 = stocks.filter((s) => s.r["20"] != null).sort((a, b) => b.r["20"]! - a.r["20"]!);
  const fh = stocks.map((s) => s.fromHigh).filter((v): v is number => v != null).sort((a, b) => a - b);
  const med = fh.length ? fh[Math.floor(fh.length / 2)] : null;
  const parts = [
    `${name} 관련주 ${n}종목 가운데 50일 이동평균선 위에 있는 종목은 ${up50}개(${Math.round((up50 / n) * 100)}%)입니다.`,
  ];
  if (r20.length) {
    const best = r20[0];
    const worst = r20[r20.length - 1];
    parts.push(
      `최근 20거래일 기준 상승 종목은 ${st.up20}개, 하락 종목은 ${st.down20}개였고, 수익률 최상위는 ${best.name}(${signed(best.r["20"])}%), 최하위는 ${worst.name}(${signed(worst.r["20"])}%)입니다.`,
    );
  }
  if (st.top3CapShare != null) {
    parts.push(
      `시가총액 상위 3종목(${st.byCap.map((s) => s.name).join("·")})이 테마 전체 시가총액의 ${st.top3CapShare.toFixed(1)}%를 차지합니다.`,
    );
  }
  if (st.withOpCount > 0) {
    parts.push(
      `최근 DART 실적 보유 ${st.withOpCount}종목 중 영업이익 흑자는 ${st.profitCount}개, 적자는 ${st.lossCount}개입니다.`,
    );
  }
  if (st.lowLiqCount > 0) {
    parts.push(`20일 거래대금 중앙값이 10억 원 미만인 저유동성 종목이 ${st.lowLiqCount}개 포함되어 있습니다.`);
  }
  if (med != null) parts.push(`종목들의 52주 고점 대비 거리는 중간값 ${med.toFixed(1)}%입니다.`);
  parts.push(
    up50 / n >= 0.6
      ? "절반을 크게 넘는 종목이 50일선 위에 있어 테마 전반이 함께 강세를 보이는 구간입니다."
      : up50 / n <= 0.3
        ? "50일선 위 종목이 적어 테마 전반은 약세 흐름이며, 상승 종목은 일부에 그치고 있습니다."
        : "50일선 위 종목이 절반 안팎이라 테마 안에서도 종목별로 흐름이 갈리고 있습니다.",
  );
  return parts.join(" ");
}
