import Link from "next/link";
import { SITE_URL } from "@/app/layout";
import { AdSlot } from "@/components/AdSlot";
import { Fold } from "@/components/Fold";
import { JsonLd } from "@/components/JsonLd";
import { SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { UsStockQuote } from "@/components/UsStocks";
import { AD_SLOTS } from "@/lib/ad-slots";
import { quarter } from "@/lib/investors13f";
import type { LiveQuote } from "@/lib/live-quotes";
import { breadcrumbLd } from "@/lib/seo";
import {
  HOLDERS_FILED_TO,
  HOLDERS_PERIOD,
  US_STOCKS,
  famousByCik,
  famousHolders,
  firmName,
  holdersOf,
  holdersSummary,
  sharesText,
  usdBig,
  type UsStock,
} from "@/lib/us-stocks";

const ymdKo = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return `${y}년 ${m}월 ${d}일`;
};

function Delta({ change, delta }: { change: string | null; delta: number | null }) {
  if (change === "new") return <span className="qtag t-lead">신규</span>;
  if (change === "add" && delta != null) return <span className="qtag t-lead">+{delta >= 100 ? Math.round(delta) : delta.toFixed(1)}%</span>;
  if (change === "reduce" && delta != null) return <span className="qtag t-lag">{delta.toFixed(1)}%</span>;
  if (change === "same") return <span className="qtag muted">유지</span>;
  return null;
}

/** 미국 개별 종목 페이지(/live/{slug}): 지금 가격·등락 + 13F로 본 보유 기관(2026-12-15 SK) */
export function UsStockPage({ s, extra }: { s: UsStock; extra?: LiveQuote }) {
  const h = holdersOf(s.ticker);
  const famous = famousHolders(s.ticker);
  const q = quarter(HOLDERS_PERIOD);
  const others = US_STOCKS.filter((o) => o.slug !== s.slug);
  const faq: [string, string][] = [
    [
      `${s.ko} 주식은 어떤 기관이 가장 많이 가지고 있나요?`,
      h
        ? `${q} 말 13F 기준으로 ${h.top
            .slice(0, 5)
            .map((t) => `${firmName(t.name).ko ?? firmName(t.name).en}(${usdBig(t.value)})`)
            .join(", ")} 순입니다. 13F를 낸 기관은 모두 ${h.holders.toLocaleString()}곳입니다.`
        : "아직 자료를 받지 못했습니다.",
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
        <Link href="/us#stocks" className="back">
          ← 미장 종목
        </Link>
        <section className="card night">
          <h1 className="night-title">
            {s.full}({s.ticker}) 주가 · 기관 보유
          </h1>
          <UsStockQuote ticker={s.ticker} />
        </section>
        <p className="lead">{holdersSummary(s)}</p>

        {famous.length > 0 && (
          <section className="card">
            <h2 className="card-title">
              유명 투자자 중 보유 <span className="muted">{q} 말 · 포트폴리오 안 비중</span>
            </h2>
            <ul className="inv-holdings">
              {famous.map((f) => (
                <li key={f.inv.id}>
                  <span className="rank-no">·</span>
                  <span className="inv-h-name">
                    <b>
                      <Link href={`/investors/${f.inv.id}`}>{f.inv.person}</Link>
                    </b>
                    <small className="muted">
                      {f.inv.firm} · {sharesText(f.shares)} · {usdBig(f.value)}
                    </small>
                  </span>
                  <span className="inv-chg">
                    <Delta change={f.change} delta={f.delta} />
                  </span>
                  <span className="num">{f.weight.toFixed(1)}%</span>
                </li>
              ))}
            </ul>
            <p className="muted small-note">오른쪽 %는 그 투자자의 13F 신고 총액 가운데 {s.ko}가 차지하는 비중이고, 꼬리표는 전 분기 대비 주식 수 변화입니다.</p>
          </section>
        )}

        {h ? (
          <section className="card">
            <h2 className="card-title">
              보유 금액 상위 기관 <span className="muted">{q} 말 13F · 상위 {h.top.length}곳</span>
            </h2>
            <dl className="night-stats us-h-stats">
              <div>
                <dt>13F 신고 기관</dt>
                <dd>{h.holders.toLocaleString()}곳</dd>
              </div>
              <div>
                <dt>보유 합계</dt>
                <dd>{usdBig(h.value)}</dd>
              </div>
              <div>
                <dt>상장주식 대비</dt>
                <dd>{h.pct != null ? `${h.pct.toFixed(1)}%` : "-"}</dd>
              </div>
            </dl>
            <p className="us-h-head muted small-note">
              <span>기관 · 주식 수 · 평가액</span>
              <span>회사 지분</span>
              <span>기관 내 비중</span>
            </p>
            <ul className="inv-holdings us-holders">
              {h.top.map((t, k) => {
                const n = firmName(t.name);
                const fam = famousByCik.get(t.cik);
                return (
                  <li key={t.cik}>
                    <span className="rank-no">{k + 1}</span>
                    <span className="inv-h-name">
                      <b>
                        {fam ? <Link href={`/investors/${fam.id}`}>{fam.person}</Link> : (n.ko ?? n.en)}
                        {fam && <span className="qtag t-lead">유명 투자자</span>}
                      </b>
                      <small className="muted">
                        {n.ko || fam ? `${n.en} · ` : ""}
                        {sharesText(t.shares)} · {usdBig(t.value)}
                      </small>
                    </span>
                    <span className="num muted">{t.pct != null ? `${t.pct.toFixed(2)}%` : "-"}</span>
                    <span className="num">{t.weight != null ? `${t.weight.toFixed(1)}%` : "-"}</span>
                  </li>
                );
              })}
            </ul>
            <Fold small title="어떻게 계산했나요">
              <p>
                SEC가 공개한 13F 자료 묶음({HOLDERS_FILED_TO ? `${ymdKo(HOLDERS_FILED_TO)}까지 접수분` : "최근 묶음"})에서 {q} 말({ymdKo(HOLDERS_PERIOD)}) 보유를 신고한 기관의
                {` ${s.ticker} `}보유를 모았습니다. 평가액은 분기 말 주가 기준이라 지금 가격과 다릅니다. 회사 지분은 보유 주식 수 ÷ 회사가 SEC에 공시한 상장주식수이고
                {s.adr ? "(미국 예탁증서라 원주와 단위가 달라 비워 뒀습니다)" : h.shares_out == null ? "(주식 클래스가 여럿이라 비워 뒀습니다)" : ""}, 기관 내 비중은 그 기관이 신고한 주식
                평가액 합계 가운데 이 종목이 차지하는 몫입니다. 같은 금융그룹이라도 계열사마다 따로 신고하면 따로 셉니다. 옵션(풋·콜)은 뺐고, 마감일 뒤에 낸 보고서는 다음 묶음에 들어갑니다.
              </p>
            </Fold>
          </section>
        ) : (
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
