import type { Metadata } from "next";
import Link from "next/link";
import { SITE_URL } from "@/app/layout";
import { Fold } from "@/components/Fold";
import { JsonLd } from "@/components/JsonLd";
import { PieChart } from "@/components/PieChart";
import { SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { koName } from "@/lib/ko-names";
import {
  PELOSI,
  PELOSI_NAME,
  PELOSI_ROLE,
  TRADE_KO,
  asOfText,
  pelosiHoldings,
  pelosiSlices,
  ptrUrl,
  rangeText,
  tradeNote,
} from "@/lib/pelosi";
import { breadcrumbLd, pageMeta } from "@/lib/seo";

const top = () =>
  pelosiHoldings()
    .slice(0, 5)
    .map((r) => koName(r.ticker, r.name))
    .join("·");

export function generateMetadata(): Metadata {
  return pageMeta({
    title: `${PELOSI_NAME} 포트폴리오 - 보유 주식·최근 매매 한눈에`,
    description: `${PELOSI_NAME}(펠로시) 주식 포트폴리오: ${asOfText()} 보유 ${top()} 등 ${pelosiHoldings().length}종목과 그 뒤 매수·매도 ${PELOSI.trades.length}건(콜옵션 포함). 미국 하원 재산·거래 신고 원문 기준입니다.`,
    keywords: ["펠로시 포트폴리오", "낸시 펠로시 포트폴리오", "펠로시 주식", "펠로시 매수", "펠로시 콜옵션", "Pelosi portfolio", "펠로시 보유 종목", "의원 주식 거래"],
    path: "/investors/pelosi",
  });
}

const ymd = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return `${y}.${m}.${d}`;
};

export default function PelosiPage() {
  const rows = pelosiHoldings();
  const trades = PELOSI.trades;
  return (
    <div className="shell">
      <SiteHeader active="us" />
      <main className="stack">
        <JsonLd
          data={breadcrumbLd(SITE_URL, [
            ["유명 투자자", "/investors"],
            [`${PELOSI_NAME} 포트폴리오`, "/investors/pelosi"],
          ])}
        />
        <p className="muted">
          <Link href="/investors">← 유명 투자자 포트폴리오</Link>
        </p>
        <h1 className="page-title">{PELOSI_NAME} 포트폴리오</h1>
        <p className="lead">
          {PELOSI_ROLE} {PELOSI_NAME}의 주식 보유와 최근 매매입니다. {asOfText()} 기준 보유 상위는 {top()}이고, 그 뒤 신고된 거래는 {trades.length}건입니다.
        </p>

        <section className="card">
          <h2 className="card-title">
            최근 매매 <span className="muted">{asOfText()} 뒤 · 거래 신고 기준</span>
          </h2>
          {trades.length ? (
            <ul className="pel-trades">
              {trades.map((t, k) => (
                <li key={k}>
                  <span className="pel-date muted">{ymd(t.date)}</span>
                  <span className="pel-what">
                    <b>
                      {koName(t.ticker, t.name)}
                      {t.kind === "option" && <span className="qtag t-weaken">콜옵션</span>}
                    </b>
                    <small className="muted">
                      {t.ticker} · {rangeText(t.low, t.high)}
                      {tradeNote(t) ? ` · ${tradeNote(t)}` : ""}
                    </small>
                  </span>
                  <a className={`inv-pill ${t.type === "buy" ? "up" : t.type === "exchange" ? "" : "down"}`} href={ptrUrl(t)} target="_blank" rel="noopener noreferrer">
                    {TRADE_KO[t.type]}
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">{asOfText()} 뒤 신고된 주식 거래가 없습니다.</p>
          )}
        </section>

        <section className="card">
          <h2 className="card-title">
            보유 비중 <span className="muted">{asOfText()} · 추정 · 1% 미만은 기타</span>
          </h2>
          <PieChart slices={pelosiSlices()} label={`${PELOSI_NAME} 포트폴리오 비중(추정)`} />
          <p className="small-note muted">
            재산 신고는 금액을 &lsquo;500만~2,500만 달러&rsquo;처럼 구간으로만 적습니다. 비중은 구간의 가운데 값으로 셈한 추정이라 실제와 다를 수 있습니다.
          </p>
        </section>

        <section className="card">
          <h2 className="card-title">
            보유 종목 <span className="muted">{asOfText()} · 신고 금액 구간</span>
          </h2>
          <ul className="inv-holdings pel-holdings">
            {rows.map((r, k) => (
              <li key={r.ticker}>
                <span className="rank-no">{k + 1}</span>
                <span className="inv-h-name">
                  <b>
                    {koName(r.ticker, r.name)}
                    {r.hasOption && <span className="qtag t-weaken">{r.hasStock ? "+콜옵션" : "콜옵션"}</span>}
                  </b>
                  <small className="muted">{r.ticker}</small>
                </span>
                <span className="num pel-range">{rangeText(r.low, r.high)}</span>
              </li>
            ))}
          </ul>
          <p className="small-note muted">
            <a href={PELOSI.annual.url} target="_blank" rel="noopener noreferrer" className="inline-link">
              연간 재산 신고 원문({PELOSI.annual.filed} 접수)
            </a>
            . 대부분 남편 폴 펠로시 명의 계좌입니다.
          </p>
        </section>

        <section className="card seo-text">
          <Fold title={`${PELOSI_NAME}, 어떤 사람인가`}>
            <p>
              미국 캘리포니아주 샌프란시스코 지역구의 민주당 하원의원으로, 여성 최초로 하원의장을 지냈습니다. 남편 폴 펠로시가 운용하는 계좌가 대형 기술주와 그 콜옵션을 자주 사고팔아, 미국과 한국에서 &lsquo;펠로시 따라 하기&rsquo;가 화제가 되곤 합니다. 2026년 선거에 나가지 않아 2027년 1월 임기를 마치면 거래 신고 의무도 끝납니다.
            </p>
          </Fold>
          <Fold title="13F와 무엇이 다른가요">
            <p>
              다른 유명 투자자는 운용사가 분기마다 내는 13F(분기 말 보유 주식 수·평가액)로 보여 주지만, 의원은 13F 대상이 아닙니다. 대신 해마다 5월 전년 말 재산을 신고하고, 주식을 사고팔면 45일 안에 거래 신고를 냅니다(STOCK Act). 그래서 날짜는 정확하지만 금액은 구간으로만 알 수 있고, 주식 수는 설명에 적힌 경우에만 알 수 있습니다.
            </p>
            <p>
              콜옵션은 정해진 값(행사가)에 주식을 살 권리로, 적은 돈으로 큰 주식 수에 거는 방식이라 주가가 오르면 이익이 크고 내리면 투자금을 모두 잃을 수 있습니다. 거래 신고가 늦게는 45일 뒤에 나오므로 지금도 같은 자리를 가지고 있는지는 알 수 없습니다.
            </p>
          </Fold>
        </section>

        <p className="small-note muted">
          자료: 미국 하원 사무처(Clerk of the House) 재산·거래 신고 원문을 하루 두 번 확인합니다. 다른 투자자는{" "}
          <Link href="/investors">유명 투자자 포트폴리오</Link>에서 볼 수 있습니다. 특정 종목의 매수·매도를 권하지 않습니다.
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}
