import Link from "next/link";
import { SITE_URL } from "@/app/layout";
import { AdSlot } from "@/components/AdSlot";
import { Fold } from "@/components/Fold";
import { JsonLd } from "@/components/JsonLd";
import { SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { UsStockQuote } from "@/components/UsStocks";
import { StockLogo } from "@/components/StockLogo";
import { AD_SLOTS } from "@/lib/ad-slots";
import { PELOSI_COLOR, PELOSI_NAME, TRADE_KO, asOfText, pelosiFor, rangeText } from "@/lib/pelosi";
import { INVESTORS, personColor, personName, quarter } from "@/lib/investors13f";
import type { LiveQuote } from "@/lib/live-quotes";
import { breadcrumbLd } from "@/lib/seo";
import {
  HOLDERS_FILED_TO,
  HOLDERS_PERIOD,
  US_STOCKS,
  famousByCik,
  famousHolders,
  firmName,
  firstFiling,
  topic,
  holdersOf,
  ymdKo,
  famousTotal,
  logoOf,
  pctText,
  sharesText,
  usdBig,
  type UsStock,
} from "@/lib/us-stocks";



function ChangePill({ change, delta }: { change: string | null; delta: number | null }) {
  if (change === "new") return <span className="chg-pill up">새로 삼</span>;
  if (change === "add" && delta != null) return <span className="chg-pill up">지난 분기보다 {delta >= 100 ? Math.round(delta) : delta.toFixed(0)}% 늘림</span>;
  if (change === "reduce" && delta != null) return <span className="chg-pill down">지난 분기보다 {Math.abs(delta).toFixed(0)}% 줄임</span>;
  if (change === "same") return <span className="chg-pill">지난 분기와 같음</span>;
  return null;
}


/** 미국 개별 종목 페이지(/live/{slug}): 지금 가격·등락 + 13F로 본 보유 기관(2026-12-15 SK) */
export function UsStockPage({ s, extra }: { s: UsStock; extra?: LiveQuote }) {
  const h = holdersOf(s.ticker);
  const q = quarter(HOLDERS_PERIOD);
  const ff = firstFiling(s);
  const ffNote = ff ? `${topic(s.ko)} ${ymdKo(s.listed!)}에 상장해 ${q} 말 13F에는 아직 없습니다. 첫 보유 신고(${ff.quarter} 말 기준)는 ${ff.open}에 공개되면 이 페이지에 바로 반영됩니다.` : null;
  // 기관 막대 눈금: 지분을 아는 종목은 10%(넘으면 그 위 5% 단위)를 끝으로(2026-12-15 SK — 1위 대비라 8%가 꽉 차 보였다)
  const maxPct = h && h.pct != null ? Math.max(...h.top.map((t) => t.pct ?? 0)) : 0;
  const pctScale = maxPct > 0 ? Math.max(10, Math.ceil(maxPct / 5) * 5) : 0;
  const famous = famousHolders(s.ticker);
  const pel = pelosiFor(s.ticker);
  const ft = famousTotal(s.ticker);
  const others = US_STOCKS.filter((o) => o.slug !== s.slug);
  const faq: [string, string][] = [
    [
      `${s.ko} 주식은 어떤 기관이 가장 많이 가지고 있나요?`,
      h
        ? `${q} 말 13F 기준으로 ${h.top
            .slice(0, 5)
            .map((t) => `${firmName(t.name).ko ?? firmName(t.name).en}(${usdBig(t.value)})`)
            .join(", ")} 순입니다. 13F를 낸 기관은 모두 ${h.holders.toLocaleString()}곳입니다.`
        : (ffNote ?? "아직 자료를 받지 못했습니다."),
    ],
    [
      "13F는 무엇이고 언제 나오나요?",
      "운용자산이 1억 달러를 넘는 미국 기관 투자자는 분기가 끝나고 45일 안에 미국 증권거래위원회(SEC)에 미국 상장 주식 보유 내역을 신고합니다. 그래서 2월·5월·8월·11월 중순에 직전 분기 말 보유가 한꺼번에 공개됩니다. 이 페이지는 SEC가 석 달마다 모아 내는 13F 자료 묶음으로 만듭니다.",
    ],
    [
      "지금도 같은 주식을 가지고 있나요?",
      "알 수 없습니다. 13F는 분기 말 하루의 보유만 보여 주고, 공개될 때는 이미 한두 달이 지나 있습니다. 공매도(빌려서 판 주식)와 해외 상장 주식은 신고 대상이 아니라 빠집니다.",
    ],
    ...(extra?.faq ?? []),
  ];
  return (
    <div className="shell">
      <SiteHeader />
      <main className="stack">
        <JsonLd data={breadcrumbLd(SITE_URL, [["미장", "/us"], [`${s.ko} 기관 보유`, `/live/${s.slug}`]])} />
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: faq.map(([a, b]) => ({ "@type": "Question", name: a, acceptedAnswer: { "@type": "Answer", text: b } })),
          }}
        />
        <Link href="/us" className="back">
          ← 미장 종목
        </Link>
        <section className="card night">
          <div className="us-hero">
            <StockLogo src={logoOf(s)} name={s.ko} size={44} />
            <h1 className="night-title">
              {s.full} <span className="muted">{s.ticker}</span>
              <small>주가 · 기관 보유</small>
            </h1>
          </div>
          <UsStockQuote ticker={s.ticker} />
        </section>

        <section className="card">
          <h2 className="card-title">
            유명 투자자 중 {s.ko}를 가진 사람 <span className="muted">{q} 말 13F</span>
          </h2>
          {famous.length ? (
            <>
              <div className="fam-chips">
                <span>
                  <b>{famous.length}명</b>
                  <small>{INVESTORS.length}명 중</small>
                </span>
                <span>
                  <b>{ft.pct != null ? pctText(ft.pct) : "-"}</b>
                  <small>회사 지분 합계</small>
                </span>
                <span>
                  <b>{usdBig(ft.value)}</b>
                  <small>합계 평가액</small>
                </span>
              </div>
              <ul className="fam-list">
                {famous.map((f) => (
                  <li key={f.inv.id}>
                    <div className="fam-top">
                      <span className="fam-who">
                        <span className="fam-name">
                          <i className="fam-dot" style={{ background: personColor(f.inv.id) }} aria-hidden />
                          <Link href={`/investors/${f.inv.id}`}>{personName(f.inv)}</Link>
                        </span>
                        <small className="muted">{f.inv.firm}</small>
                      </span>
                      <ChangePill change={f.change} delta={f.delta} />
                    </div>
                    <div className="fam-bar" title={`포트폴리오의 ${f.weight.toFixed(1)}%`}>
                      <i style={{ width: `${Math.max(1, Math.min(100, f.weight))}%` }} />
                    </div>
                    <p className="fam-meta">
                      {f.pct != null && <b className="fam-own">회사 지분 {pctText(f.pct)}</b>}
                      <b>포트폴리오의 {f.weight.toFixed(1)}%</b>
                      <span className="muted">
                        {sharesText(f.shares)} · {usdBig(f.value)}
                      </span>
                    </p>
                  </li>
                ))}
              </ul>
              <p className="muted small-note">
                막대는 그 투자자가 13F로 신고한 미국 주식 전체를 100으로 볼 때 {s.ko}가 차지하는 몫입니다. 꼬리표는 직전 분기 말보다 주식 수가 얼마나 늘었는지·줄었는지입니다.
              </p>
            </>
          ) : (
            <p className="muted">{ffNote ?? `유명 투자자 ${INVESTORS.length}명 가운데 ${q} 말에 ${s.ko}를 가진 사람은 없습니다.`}</p>
          )}
          {pel && (
            <div className="pel-stock">
              <div className="fam-top">
                <span className="fam-who">
                  <span className="fam-name">
                    <i className="fam-dot" style={{ background: PELOSI_COLOR }} aria-hidden />
                    <Link href="/investors/pelosi">{PELOSI_NAME}</Link>
                  </span>
                  <small className="muted">의원 재산·거래 신고(13F 아님)</small>
                </span>
              </div>
              <p className="fam-meta">
                {pel.holding ? (
                  <b>
                    {asOfText()} 보유 {rangeText(pel.holding.low, pel.holding.high)}
                    {pel.holding.hasOption ? (pel.holding.hasStock ? " (콜옵션 포함)" : " (콜옵션)") : ""}
                  </b>
                ) : (
                  <span className="muted">{asOfText()} 보유 신고 없음</span>
                )}
              </p>
              {pel.trades.slice(0, 3).map((t, k) => (
                <p key={k} className="fam-meta">
                  <span className={`inv-pill ${t.type === "buy" ? "up" : t.type === "exchange" ? "" : "down"}`}>{TRADE_KO[t.type]}</span>
                  <span className="muted">
                    {t.date.replaceAll("-", ".")} · {t.kind === "option" ? "콜옵션 · " : ""}
                    {rangeText(t.low, t.high)}
                  </span>
                </p>
              ))}
            </div>
          )}
        </section>

        {h ? (
          <section className="card">
            <h2 className="card-title">
              가장 많이 가진 기관 {h.top.length}곳 <span className="muted">{q} 말 13F · 평가액 순</span>
            </h2>
            <p className="muted small-note inst-legend">
              {pctScale ? `막대 길이 = 회사 지분(끝까지 = ${pctScale}%)` : "막대 길이 = 평가액(1위 대비)"}
              {h.top.some((t) => famousByCik.has(t.cik)) ? " · 주황 막대는 유명 투자자" : ""}
            </p>
            <ol className="inst-bars">
              {h.top.map((t, k) => {
                const n = firmName(t.name);
                const fam = famousByCik.get(t.cik);
                return (
                  <li key={t.cik} className={fam ? "fam" : ""}>
                    <span className="rank-no">{k + 1}</span>
                    <div className="inst-body">
                      <p className="inst-line">
                        <b>{fam ? <Link href={`/investors/${fam.id}`}>{personName(fam)}</Link> : (n.ko ?? n.en)}</b>
                        <span className="inst-pct">{t.pct != null ? `지분 ${pctText(t.pct)}` : usdBig(t.value)}</span>
                      </p>
                      <div className="inst-bar">
                        <i
                          style={{
                            width: `${Math.max(1, Math.min(100, pctScale && t.pct != null ? (t.pct / pctScale) * 100 : (t.value / h.top[0].value) * 100))}%`,
                          }}
                        />
                      </div>
                      <small className="muted">
                        {n.ko || fam ? `${n.en} · ` : ""}
                        {usdBig(t.value)} · {sharesText(t.shares)}
                      </small>
                    </div>
                  </li>
                );
              })}
            </ol>
            <Fold small title="어떻게 계산했나요">
              <p>
                SEC가 공개한 13F 자료 묶음({HOLDERS_FILED_TO ? `${ymdKo(HOLDERS_FILED_TO)}까지 접수분` : "최근 묶음"})에서 {q} 말({ymdKo(HOLDERS_PERIOD)}) 보유를 신고한 기관의
                {` ${s.ticker} `}보유를 모았습니다. 막대 길이는 회사 지분(지분을 모르는 종목은 1위 기관 평가액 대비)입니다. 평가액은 분기 말 주가 기준이라 지금 가격과 다릅니다. 지분은 보유 주식 수 ÷ 회사가 SEC에 공시한
                상장주식수이고{s.adr ? "(미국 예탁증서라 원주와 단위가 달라 평가액만 적었습니다)" : h.shares_out == null ? "(주식 클래스가 여럿이라 평가액만 적었습니다)" : ""}, 같은 금융그룹이라도
                계열사마다 따로 신고하면 따로 셉니다. 옵션(풋·콜)은 뺐고, 마감일 뒤에 낸 보고서는 다음 묶음에 들어갑니다.
              </p>
            </Fold>
          </section>
        ) : ffNote ? null : (
          <section className="card">
            <p className="muted">13F 보유 기관 자료를 아직 받지 못했습니다.</p>
          </section>
        )}

        {extra?.lead && <p className="lead">{extra.lead}</p>}
        <AdSlot slot={AD_SLOTS.board} />
        <section className="card seo-text">
          <Fold title="자주 묻는 질문">
            {faq.map(([a, b]) => (
              <div key={a}>
                <h3>{a}</h3>
                <p>{b}</p>
              </div>
            ))}
          </Fold>
          <Fold title="유의할 점">
            <p>
              가격은 거래소 공식 시세가 아니라 해외에서 24시간 거래되는 무기한선물로 본 참고값입니다. 기관 보유는 공개 신고 자료를 옮긴 것이며, 특정 종목의 매수·매도를 권하지 않습니다.
            </p>
          </Fold>
        </section>
        <section className="card">
          <h2 className="card-title">다른 미국 종목 기관 보유</h2>
          <p className="us-other">
            {others.map((o, k) => (
              <span key={o.slug}>
                {k > 0 && " · "}
                <Link href={`/live/${o.slug}`}>{o.ko}</Link>
              </span>
            ))}
          </p>
          <ul className="guide-links">
            <li>
              <Link href="/investors">유명 투자자 포트폴리오</Link>
            </li>
            <li>
              <Link href="/live/nasdaq-100">나스닥 100 선물 실시간</Link>
            </li>
            <li>
              <Link href="/night">코스피 야간선물 실시간 추정</Link>
            </li>
          </ul>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
