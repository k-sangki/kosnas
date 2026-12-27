import type { CSSProperties } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SITE_URL } from "@/app/layout";
import { AdSlot } from "@/components/AdSlot";
import { Fold } from "@/components/Fold";
import { JsonLd } from "@/components/JsonLd";
import { SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { SiteLinks } from "@/components/SiteLinks";
import { Leaders, SplitBar, StatMeter, TopBars } from "@/components/EarnVisuals";
import { StockLogo } from "@/components/StockLogo";
import { ThemeStockBoard } from "@/components/ThemeStockBoard";
import { AD_SLOTS } from "@/lib/ad-slots";
import { eokText, pct, periodShort, periodText } from "@/lib/earnings";
import {
  GROWTH_MIN,
  findEarnSector,
  noRevenue,
  rateRank,
  sectorEarnings,
  sectorFaq,
  sectorRates,
  sectorStats,
  type EarnSector,
  type EarnStock,
} from "@/lib/sector-earnings";
import { krLogo } from "@/lib/kr-logos";
import { rankKeys } from "@/lib/earn-rank";
import { indColors, sectorLook } from "@/lib/sector-look";
import { SECTOR_NOTES } from "@/lib/sector-notes";
import { industryPages } from "@/lib/sectors";
import { breadcrumbLd, datasetLd, industryLabel, pageMeta } from "@/lib/seo";

/**
 * 국내 섹터 페이지: 어떤 종목이 있고 어떤 게 대장주인지, 최근 분기 실적은 어떤지.
 * 숫자는 DART 분기 실적뿐이다(시세·등락률·시가총액은 싣지 않는다, 2026-12-27).
 */
export const dynamicParams = false;

export function generateStaticParams() {
  return sectorEarnings().sectors.map((s) => ({ market: "kr", id: s.id }));
}

/** '금융' + '섹터', '반도체주'처럼 찾는 말 */
const keywords = (s: EarnSector) => {
  const flat = s.name.replace(/[·\s]/g, "");
  return [
    ...new Set([
      s.name,
      `${s.name} 섹터`,
      `${s.name} 관련주`,
      `${s.name} 대장주`,
      `${flat}대장주`,
      `${flat}관련주`,
      `${s.name}주 종목`,
      `${s.name} 영업이익 순위`,
      ...s.leaders.map((x) => x.name),
      ...(s.industries.length > 1 ? s.industries.map((i) => i.name) : []),
    ]),
  ];
};

export async function generateMetadata({ params }: PageProps<"/[market]/sector/[id]">): Promise<Metadata> {
  const { id } = await params;
  const s = findEarnSector(id);
  if (!s) return {};
  const inds = s.industries.filter((i) => !i.name.endsWith(" 기타")).map((i) => i.name);
  return pageMeta({
    title: `${s.name} 대장주·관련주 ${s.stocks.length}종목 - ${s.name} 섹터 실적 순위`,
    description: `${s.name} 대장주 ${s.leaders.map((x) => x.name).join("·")}와 ${s.name} 섹터 ${s.stocks.length}종목의 ${periodText(sectorEarnings().period)} ${noRevenue(s.id) ? "영업이익·순이익" : "영업이익·매출·매출 증가율"} 순위.${
      inds.length > 1 ? ` ${inds.join("·")} 산업별 종목과` : ""
    } 최근 다섯 분기 실적을 비교하세요.`,
    keywords: keywords(s),
    path: `/kr/sector/${s.id}`,
  });
}

export default async function SectorPage({ params }: PageProps<"/[market]/sector/[id]">) {
  const { market, id } = await params;
  const s = findEarnSector(id);
  if (market !== "kr" || !s) notFound();
  const st = sectorStats(s);
  const rates = sectorRates(s);
  const faq = sectorFaq(s);
  const note = SECTOR_NOTES[s.id];
  const period = periodText(sectorEarnings().period);
  const plain = noRevenue(s.id);
  const pages = new Set(industryPages("kr").map((i) => i.id));
  const tops: (readonly [string, (readonly [EarnStock, string | null, number])[]])[] = [
    ["영업이익", st.byOp.map((x) => [x.s, eokText(x.q.op), x.q.op ?? 0] as const)],
    ...(plain
      ? ([["순이익", st.byNet.map((x) => [x.s, eokText(x.q.net), x.q.net ?? 0] as const)]] as const)
      : ([
          ["매출", st.byRev.map((x) => [x.s, eokText(x.q.rev), x.q.rev ?? 0] as const)],
          ["매출 증가율", st.byGrowth.map((x) => [x.s, pct(x.g), x.g ?? 0] as const)],
        ] as const)),
  ];
  // 산업별 묶음. 산업 이름이 없는 종목은 '그 밖'으로
  const groups = [
    ...s.industries.map((i) => ({ ...i, stocks: s.stocks.filter((x) => x.ind === i.id) })),
    { id: `${s.id}-none`, name: "그 밖", stocks: s.stocks.filter((x) => !s.industries.some((i) => i.id === x.ind)) },
  ]
    .filter((g) => g.stocks.length)
    .sort((a, b) => b.stocks.length - a.stocks.length);

  const colors = indColors(groups.map((g) => g.id));
  const look = sectorLook(s.id);
  const now = rates[0];

  return (
    <div className="shell earn-page" style={{ "--sec": look.color } as CSSProperties}>
      <SiteHeader active="kr" />
      <main className="stack">
        <JsonLd
          data={datasetLd(SITE_URL, {
            name: `${s.name} 섹터 종목과 분기 실적`,
            description: `코스피·코스닥 ${s.name} 섹터 ${s.stocks.length}종목의 산업 분류와 대장주, ${period} ${plain ? "영업이익과 순이익" : "매출과 영업이익, 전년 같은 분기 대비 증가율"}, 최근 다섯 분기 실적 표입니다.`,
            path: `/kr/sector/${s.id}`,
            asof: sectorEarnings().updated,
            earnings: true,
            keywords: keywords(s),
          })}
        />
        <JsonLd
          data={breadcrumbLd(SITE_URL, [
            ["국장 섹터 순환", "/kr"],
            [`${s.name} 섹터`, `/kr/sector/${s.id}`],
          ])}
        />
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
          }}
        />
        <Link href="/kr" className="back">
          ← 섹터 순환
        </Link>
        <section className="card earn-hero">
          <h1 className="page-title">
            <span className="earn-emoji" aria-hidden>
              {look.emoji}
            </span>
            {s.name} 대장주·관련주 {s.stocks.length}종목
          </h1>
          <p className="lead">
            {s.intro} 대표 기업은 {s.leaders.map((x) => x.name).join(", ")}이며, {period} 영업이익은 {st.profit}종목이 흑자, {st.loss}종목이 적자입니다.
          </p>
          <div className="earn-stats">
            <SplitBar profit={st.profit} loss={st.loss} />
            {!plain && <StatMeter label="매출이 늘어난 종목" value={now.revUp} />}
            <StatMeter label="영업이익이 늘어난 종목" value={now.opUp} />
          </div>
        </section>

        <section className="card">
          <h2 className="card-title">
            {s.name} 대장주 <span className="muted">대표 기업</span>
          </h2>
          <Leaders rows={s.leaders.map((x) => ({ ...x, logo: krLogo(x.code), color: colors[x.ind ?? `${s.id}-none`], tag: s.industries.length > 1 ? x.note : null }))} />
          <p className="muted small-note">오른쪽은 {period} 영업이익과 전년 같은 분기 대비. 사업 내용으로 고른 기업이며 순서는 순위가 아닙니다.</p>
        </section>

        <section className="card">
          <h2 className="card-title">
            실적 상위 <span className="muted">{period} · 제목을 누르면 50위까지</span>
          </h2>
          <TopBars groups={tops.map(([label, rows], i) => ({ label, href: `/kr/sector/${s.id}/${rankKeys(plain)[i]}`, rows: rows.map(([x, text, v]) => ({ code: x.code, name: x.name, logo: krLogo(x.code), text, v })) }))} />
          {!plain && <p className="muted small-note">매출 증가율은 전년 같은 분기 대비, 전년과 올해 분기 매출이 모두 {GROWTH_MIN}억원 이상인 회사만 비교했습니다.</p>}
        </section>

        <section className="card">
          <h2 className="card-title">
            산업별 종목 <span className="muted">누르면 전체 종목</span>
          </h2>
          {groups.length > 1 && (
            <div className="ind-mix" aria-hidden>
              {groups.map((g) => (
                <i key={g.id} style={{ flexGrow: g.stocks.length, background: colors[g.id] }} title={`${g.name} ${g.stocks.length}종목`} />
              ))}
            </div>
          )}
          <ul className="ind-groups">
            {groups.map((g) => (
              <li key={g.id}>
                <details>
                  <summary>
                    <i className="ind-dot" style={{ background: colors[g.id] }} aria-hidden />
                    <b>{g.name}</b> <span className="muted">{g.stocks.length}종목</span>
                    <small className="muted">{g.stocks.slice(0, 3).map((x) => x.name).join(" · ")}</small>
                  </summary>
                  <div id={`ind-${g.id}`} className="ind-body">
                    <ul className="logo-chips">
                      {g.stocks.map((x) => (
                        <li key={x.code}>
                          <StockLogo src={krLogo(x.code)} name={x.name} size={22} /> {x.name}
                        </li>
                      ))}
                    </ul>
                    {pages.has(g.id) && (
                      <Link href={`/kr/industry/${g.id}`} className="inline-link">
                        {industryLabel(g.name)} 관련주 자세히
                      </Link>
                    )}
                  </div>
                </details>
              </li>
            ))}
          </ul>
          <p className="muted small-note">이름은 {period} 영업이익이 큰 순서입니다.</p>
        </section>

        <section className="card">
          <h2 className="card-title">
            {s.name} 종목별 실적 <span className="muted">누르면 다섯 분기 실적</span>
          </h2>
          <ThemeStockBoard stocks={s.stocks.map((x) => ({ ...x, logo: krLogo(x.code), color: colors[x.ind ?? `${s.id}-none`] }))} limit={20} noRevenue={plain} />
        </section>

        <section className="card">
          <h2 className="card-title">
            섹터 실적 흐름 <span className="muted">종목 수 비율</span>
          </h2>
          <table className="ptable heat">
            <thead>
              <tr>
                <th>분기</th>
                <th>흑자</th>
                {!plain && <th>매출 증가</th>}
                <th>영업이익 증가</th>
              </tr>
            </thead>
            <tbody>
              {rates.map((r) => (
                <tr key={r.p}>
                  <td>{periodShort(r.p)}</td>
                  <td style={heat(r.profit)}>{r.profit ?? "-"}%</td>
                  {!plain && <td style={heat(r.revUp)}>{r.revUp ?? "-"}%</td>}
                  <td style={heat(r.opUp)}>{r.opUp ?? "-"}%</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="muted small-note">매출·영업이익 증가는 전년 같은 분기보다 늘어난 종목의 비율입니다.</p>
          <p>{summary(s, st)}</p>
        </section>

        <AdSlot slot={AD_SLOTS.sector} />
        <section className="card seo-text">
          {note && (
            <>
              <Fold title={`${s.name} 섹터를 움직이는 것`}>
                <p>{note.drivers}</p>
              </Fold>
              <Fold title={`${s.name} 실적을 볼 때 참고할 점`}>
                <p>{note.watch}</p>
              </Fold>
            </>
          )}
          <Fold title="자주 묻는 질문">
            {faq.map(([q, a]) => (
              <div key={q}>
                <h3>{q}</h3>
                <p>{a}</p>
              </div>
            ))}
          </Fold>
          <Fold title="유의할 점">
            <p>
              실적은 DART에 공시된 분기 숫자이고 4분기는 연간 실적에서 3분기 누적을 뺀 값입니다. 자회사를 합친 연결 숫자라 지주회사와 자회사의 실적이 겹칠 수 있고, 정정 공시에 따라 바뀔 수 있습니다. 특정 종목의 매수·매도를 권하지 않습니다.
            </p>
          </Fold>
        </section>

        <section className="card">
          <h2 className="card-title">함께 보기</h2>
          <SiteLinks show={["sectors"]} />
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}

/** 비율이 높을수록 섹터 색이 진한 칸 */
const heat = (v: number | null | undefined) => (v == null ? undefined : ({ "--h": `${Math.round(6 + v * 0.42)}%` } as CSSProperties));

/** 그 분기 실적으로 쓰는 한 문단. 공시된 숫자와 섹터끼리의 비교를 적을 뿐 권유하지 않는다 */
function summary(s: EarnSector, st: ReturnType<typeof sectorStats>) {
  const some = (xs: { name: string }[]) => xs.slice(0, 4).map((x) => x.name).join("·") + (xs.length > 4 ? ` 등 ${xs.length}종목` : "");
  const [now, prev] = sectorRates(s);
  const parts: string[] = [];
  const say = (k: "profit" | "revUp" | "opUp", text: string) => {
    const r = rateRank(s, k);
    if (r) parts.push(`${text} ${now[k]}%로 ${r.of}개 섹터 가운데 ${r.n}번째로 높습니다.`);
  };
  say("profit", `${periodText(sectorEarnings().period)}에 영업이익 흑자를 낸 ${s.name} 종목의 비율은`);
  say("opUp", "전년 같은 분기보다 영업이익이 늘어난 종목의 비율은");
  if (prev && now.opUp != null && prev.opUp != null && Math.abs(now.opUp - prev.opUp) >= 5)
    parts.push(`영업이익이 늘어난 종목의 비율은 바로 앞 분기(${prev.opUp}%)보다 ${now.opUp > prev.opUp ? "높아졌습니다" : "낮아졌습니다"}.`);
  if (st.toProfit.length) parts.push(`1년 전 적자에서 흑자로 돌아선 곳은 ${some(st.toProfit)}입니다.`);
  if (st.toLoss.length) parts.push(`흑자에서 적자로 바뀐 곳은 ${some(st.toLoss)}입니다.`);
  return parts.join(" ");
}
