import type { CSSProperties } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SITE_URL } from "@/app/layout";
import { AdSlot } from "@/components/AdSlot";
import { AD_SLOTS } from "@/lib/ad-slots";
import { Leaders, SplitBar, StatMeter, TopBars } from "@/components/EarnVisuals";
import { Fold } from "@/components/Fold";
import { JsonLd } from "@/components/JsonLd";
import { SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { ThemeStockBoard } from "@/components/ThemeStockBoard";
import { THEME_GUIDES } from "@/lib/theme-guides";
import { SiteLinks } from "@/components/SiteLinks";
import { breadcrumbLd, datasetLd, pageMeta } from "@/lib/seo";
import { krLogo } from "@/lib/kr-logos";
import { themeLook } from "@/lib/sector-look";
import { THEME_GROWTH_MIN, eokText, pct, periodText } from "@/lib/earnings";
import { THEMES, findTheme, themeData, themeFaq, themeLabel, themeLeaders, themePeriod, themeSeoTitle, themeStats, themeUpdated } from "@/lib/themes";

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
  const count = themeData(t.id).length;
  const names = themeLeaders(t).map((s) => s.name);
  return pageMeta({
    title: themeSeoTitle(t, count),
    description: `${t.name} 관련주 ${count}종목과 대장주 ${names.join("·")}. 종목별 관련 사업과 ${periodText(themePeriod)} 영업이익·매출·매출 증가율 순위, 최근 다섯 분기 실적을 한 화면에서 비교하세요.`,
    keywords: [...t.keywords, `${t.name} 주식`, `${t.name}주 대장주`, `${t.name} 관련주 실적`, ...names],
    path: `/kr/theme/${t.id}`,
  });
}

export default async function ThemePage({
  params,
}: PageProps<"/[market]/theme/[id]">) {
  const { market, id } = await params;
  const t = findTheme(id);
  if (market !== "kr" || !t) notFound();
  const stocks = themeData(t.id);
  const leaders = themeLeaders(t);
  const st = themeStats(stocks);
  const faq = themeFaq(t);
  const period = periodText(themePeriod);
  const cmp = stocks.flatMap((x) => x.q.slice(-1)).filter((q) => q.p === themePeriod && q.op != null && q.op0 != null);
  const look = themeLook(t.id);
  const others = THEMES.filter((o) => o.id !== t.id);

  return (
    <div className="shell earn-page" style={{ "--sec": look.color } as CSSProperties}>
      <SiteHeader active="kr" />
      <main className="stack">
        <JsonLd
          data={datasetLd(SITE_URL, {
            name: `${themeLabel(t)} 관련주 실적`,
            description: `공시된 사업 내용으로 고른 ${t.name} 관련주 ${stocks.length}종목의 ${period} 매출과 영업이익, 전년 같은 분기 대비 증가율, 최근 다섯 분기 실적 표입니다.`,
            path: `/kr/theme/${t.id}`,
            asof: themeUpdated,
            earnings: true,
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
        <section className="card earn-hero">
          <h1 className="page-title">
            <span className="earn-emoji" aria-hidden>
              {look.emoji}
            </span>
            {themeLabel(t)} 관련주·대장주 {stocks.length}종목
          </h1>
          <p className="lead">
            {t.about} {period} 영업이익은 {st.profit}종목이 흑자, {st.loss}종목이 적자입니다.
          </p>
          <div className="earn-stats">
            <SplitBar profit={st.profit} loss={st.loss} />
            <StatMeter label="매출이 늘어난 종목" value={share(st.revUp, st.revCount)} />
            <StatMeter label="영업이익이 늘어난 종목" value={share(cmp.filter((q) => q.op! > q.op0!).length, cmp.length)} />
          </div>
        </section>

        <section className="card">
          <h2 className="card-title">
            {t.name} 대장주 <span className="muted">대표 기업</span>
          </h2>
          <Leaders rows={leaders.map((x) => ({ ...x, logo: krLogo(x.code) }))} />
          <p className="muted small-note">오른쪽은 {period} 영업이익. 사업 내용으로 고른 기업이며 순서는 순위가 아닙니다.</p>
        </section>

        <section className="card">
          <h2 className="card-title">
            실적 상위 <span className="muted">{period} · 제목을 누르면 50위까지</span>
          </h2>
          <TopBars
            groups={[
              { label: "영업이익", href: `/kr/theme/${t.id}/op`, rows: st.byOp.map((x) => top(x.s, eokText(x.q.op), x.q.op)) },
              { label: "매출", href: `/kr/theme/${t.id}/rev`, rows: st.byRev.map((x) => top(x.s, eokText(x.q.rev), x.q.rev)) },
              { label: "매출 증가율", href: `/kr/theme/${t.id}/growth`, rows: st.byGrowth.map((x) => top(x.s, pct(x.g), x.g)) },
            ]}
          />
          <p className="muted small-note">매출 증가율은 전년 같은 분기 대비, 전년과 올해 분기 매출이 모두 {THEME_GROWTH_MIN}억원 이상인 회사만 비교했습니다. 실적은 회사 전체 숫자라 큰 회사는 {t.name} 사업의 몫이 작을 수 있습니다.</p>
        </section>

        <section className="card">
          <h2 className="card-title">
            {t.name} 관련주 전체 <span className="muted">{stocks.length}종목 · 누르면 다섯 분기 실적</span>
          </h2>
          {stocks.length ? <ThemeStockBoard stocks={stocks.map((x) => ({ ...x, logo: krLogo(x.code) }))} /> : <p className="muted">지금은 자료가 없습니다.</p>}
        </section>

        {st.count > 0 && (
          <section className="card seo-text">
            <h2 className="card-title">
              실적으로 본 {t.name} 관련주 <span className="muted">{period}</span>
            </h2>
            <p>{themeSummary(t.name, st)}</p>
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
              관련주와 대장주는 코스나스가 사업보고서·공시에 적힌 사업 내용을 바탕으로 고른 것이며, 빠진 종목이나 테마 매출 비중이 작은 종목이 있을 수 있습니다. 실적은 DART에 공시된 분기 숫자이고 4분기는 연간 실적에서 3분기 누적을 뺀 값입니다. 정정 공시에 따라 바뀔 수 있습니다. 특정 종목의 매수·매도를 권하지 않습니다.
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
          </ul>
          <SiteLinks show={["sectors"]} />
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}

const top = (s: { code: string; name: string }, text: string | null, v: number | null | undefined) => ({ code: s.code, name: s.name, logo: krLogo(s.code), text, v: v ?? 0 });

const share = (n: number, of: number) => (of ? Math.round((n / of) * 100) : null);

/** 그 분기 실적으로 쓰는 한 문단. 공시된 숫자를 적을 뿐 권유하지 않는다 */
function themeSummary(name: string, st: ReturnType<typeof themeStats>) {
  const some = (xs: { name: string }[]) => xs.slice(0, 4).map((s) => s.name).join("·") + (xs.length > 4 ? ` 등 ${xs.length}종목` : "");
  const parts = [`${periodText(themePeriod)} 실적을 낸 ${name} 관련주 ${st.count}종목 가운데 영업이익이 흑자인 곳은 ${st.profit}종목, 적자인 곳은 ${st.loss}종목입니다.`];
  if (st.revCount) parts.push(`매출이 전년 같은 분기보다 늘어난 곳은 비교할 수 있는 ${st.revCount}종목 중 ${st.revUp}종목입니다.`);
  if (st.toProfit.length) parts.push(`1년 전 적자에서 흑자로 돌아선 곳은 ${some(st.toProfit)}입니다.`);
  if (st.toLoss.length) parts.push(`반대로 흑자에서 적자로 바뀐 곳은 ${some(st.toLoss)}입니다.`);
  if (st.byGrowth.length) parts.push(`매출 증가율이 가장 높은 곳은 ${st.byGrowth[0].s.name}(${pct(st.byGrowth[0].g)})입니다.`);
  const total = st.profit + st.loss;
  if (total)
    parts.push(
      st.profit / total >= 0.7
        ? "이미 이익을 내는 회사가 많아 실적의 방향을 비교하기 좋은 테마입니다."
        : st.profit / total <= 0.4
          ? "아직 적자인 회사가 더 많아, 지금 실적보다 앞으로의 기대가 크게 작용하는 테마입니다."
          : "이익을 내는 회사와 아직 적자인 회사가 섞여 있어 종목별로 나눠 봐야 하는 테마입니다.",
    );
  return parts.join(" ");
}
