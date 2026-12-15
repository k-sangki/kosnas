import Link from "next/link";
import { AdSlot } from "./AdSlot";
import { AD_SLOTS } from "@/lib/ad-slots";
import { Fold } from "./Fold";
import { FOMO_VISIBLE } from "@/lib/fear-greed";
import { NightBoard } from "./NightBoard";
import { UsHoldersPromo, type PromoItem } from "./UsHoldersPromo";
import { US_STOCKS, famousTotal, firstFiling, logoOf } from "@/lib/us-stocks";

/** 첫 화면 미장 종목 카드에 넣을 종목 목록(서버에서 만들어 작은 목록만 넘긴다) */
function promoItems(): PromoItem[] {
  return US_STOCKS.filter((s) => !firstFiling(s)).map((s) => ({
    slug: s.slug,
    ko: s.ko,
    ticker: s.ticker,
    logo: logoOf(s),
    n: famousTotal(s.ticker).count,
  }));
}
import { THEMES } from "@/lib/themes";
import { SiteLinks } from "./SiteLinks";

export const NIGHT_FAQ: [string, string][] = [
  [
    "코스피 야간선물은 몇 시에 거래하나요?",
    "한국거래소의 코스피200 선물 야간 거래는 평일 18:00에 시작해 다음 날 06:00에 끝납니다. 주간 거래는 08:45~15:45입니다. 이 화면은 그보다 넓게 15:45부터 다음 날 09:00까지의 흐름을 추정합니다.",
  ],
  [
    "여기 숫자가 실제 코스피 야간선물 시세인가요?",
    "아닙니다. 한국거래소 야간선물 실시간 시세는 증권사 HTS·MTS에서 볼 수 있고, KosNas는 해외 무기한선물 가격으로 코스피200 선물 수준을 계산한 추정치를 보여 줍니다. 초기 소표본 점검(2026년 10월 6~21일, 11거래일)에서 06:00 야간선물 종가와의 등락률 평균 절대 오차는 0.19%포인트였으나 표본이 작아 참고용이며, 최신 누적 검증 결과는 이 화면의 '적중 검증'에서 확인할 수 있습니다.",
  ],
  [
    "코스피 야간 흐름으로 다음 날 코스피 시가를 알 수 있나요?",
    "방향을 가늠하는 참고 자료로 쓸 수 있습니다. 초기 11거래일 점검에서 09:00 직전 추정값과 다음 날 코스피200 시가의 등락률 평균 절대 오차는 0.35%포인트(야간선물 종가 그대로 사용 시 0.94%포인트)였으며, 이후 매일 09:00 추정값과 실제 KRX 주간 시가의 누적 평균 오차·중앙값 오차·최대 오차·방향 일치율을 사후 보정 없이 '적중 검증'에 공개합니다. 다만 아침 동시호가와 개장 직전 뉴스에 따라 실제 시가는 크게 달라질 수 있습니다.",
  ],
  [
    "야선이 뭔가요? 야간선물 지수는 어디서 보나요?",
    "야선은 코스피200 야간선물을 줄여 부르는 말입니다. 한국거래소 야간 시장(18:00~06:00)에서 거래되는 코스피200 선물 가격으로, 밤사이 미국 증시와 환율 움직임이 반영돼 다음 날 코스피 분위기를 가늠하는 데 많이 씁니다. 공식 시세는 증권사 HTS·MTS에서 보고, 이 화면에서는 해외 시세로 계산한 야간선물 지수 추정치를 15:45부터 다음 날 09:00까지 차트로 볼 수 있습니다.",
  ],
  [
    "코스피선물과 코스피200은 어떻게 다른가요?",
    "코스피200은 코스피 대표 200종목으로 만든 지수이고, 코스피선물(코스피200 선물)은 이 지수를 미래 가격으로 사고파는 파생상품입니다. 선물 가격은 만기까지의 금리와 배당 때문에 지수와 조금 차이가 나지만 거의 함께 움직입니다.",
  ],
];

/**
 * 홈(/) 대시보드와 야간선물(/night) 상세 본문을 분리해 렌더링한다.
 * 두 주소의 본문이 겹치면 검색엔진이 /night 대신 홈이나 다른 문서를 고르므로,
 * 홈(/)은 전체 금융 대시보드 안내·전용 화면 허브로, /night는 코스피200 야간선물 추정·해설·FAQ 전용 화면으로 분리한다.
 */
export function NightContent({ page = "home" }: { page?: "home" | "night" }) {
  if (page === "night") {
    return (
      <>
        {/* /night: 카드 제목이 곧 검색용 h1(고정 글자). 위에 따로 제목·안내 두 줄을 두면 같은 제목이 두 번 보여 뺐다(2026-11-24 SK).
            삼성전자·SK하이닉스 야간 차트 링크는 아래 관련 페이지 줄에 있다 */}
        <NightBoard heading="h1" fixed="코스피200 야간선물 실시간 추정" />
        <Fold small title="이 화면은 무엇인가요" className="lead-fold">
          <p className="lead">
            코스피200 야간선물(흔히 &lsquo;야선&rsquo;)이 지금 어디쯤인지, 국내
            장이 끝난 15:45부터 다음 날 09:00까지 해외에서 24시간 거래되는 한국
            관련 무기한선물(KR200·EWY)로 코스피200 선물 수준을 실시간 추정해
            차트로 보여 주는 전용 화면입니다. 한국거래소 야간선물(18:00~06:00)이
            끝난 새벽부터 아침 개장 전까지도 이어서 볼 수 있습니다.
          </p>
        </Fold>
        <AdSlot slot={AD_SLOTS.board} />
        <section className="card seo-text">
          <Fold title="코스피 야간선물 시세, 이렇게 읽으면 됩니다">
            <p>
              코스피200 선물은 한국거래소(KRX)에서 주간(08:45~15:45)과
              야간(18:00~다음 날 06:00)에 거래됩니다. 야간 거래는 한국 장이 닫힌
              사이 미국 증시와 환율, 주요 경제지표 발표가 한국 대형주에 어떻게
              반영될지를 미리 보여 주는 역할을 합니다. 그래서 흔히 &lsquo;야선이
              올랐다·빠졌다&rsquo;는 말은 다음 날 코스피가 어느 쪽으로
              출발할지에 대한 시장의 첫 반응으로 쓰입니다.
            </p>
            <p>
              등락률을 읽을 때는 단순 전일 대비인지, 기준가 대비인지부터
              구분해야 합니다. 이 화면은 기본적으로 그날 KRX 주간 선물
              종가(15:45) 대비 등락률을 보여 줍니다. 같은 시각 코스피200
              현물(15:30 마감)의 단순 전일 대비와 숫자가 다르게 보일 수 있는데,
              선물과 현물 사이에는 만기까지의 이자·배당 몫(베이시스)과
              15:30~15:45 사이 선물만 거래된 변동분이 포함되기 때문입니다. 주간
              종가가 반영되기 전이거나 분기 만기일에는 15:45 기준가 대비로 자동
              전환해 표시합니다.
            </p>
            <p>
              이 추정값은 해외 24시간 무기한선물 데이터인 KR200과 EWY(한국
              대형주 ETF)를 바탕으로 계산합니다. 06:00까지는 KR200 무기한선물
              기준가를 선물 수준으로 환산하고, 06:00~09:00 구간은 EWY와 KR200
              움직임을 반반 반영해 새벽 미국 선물·환율 변화를 아침 개장 직전까지
              이어서 추적합니다. 따라서 KRX 공식 야간선물 체결가와는 괴리가 생길
              수 있으며, 06:00 야간 마감 이후 변동과 아침 동시호가 주문에 따라
              다음 날 실제 시가와도 차이가 날 수 있습니다.
            </p>
            <p>
              3·6·9·12월 둘째 목요일은 선물 만기일입니다. 만기 전후로는 가장
              많이 거래되는 월물이 다음 분기로 바뀌어, 만기를 앞둔 며칠은 이자
              몫 차이 때문에 선물 가격과 지수 사이 간격이 평소와 달라 보일 수
              있습니다.
            </p>
          </Fold>
          <Fold title="유의할 점">
            <p>
              이 화면의 숫자는 한국거래소(KRX)의 공식 코스피200 야간선물 시세가
              아니라 KosNas가 해외 무기한선물(KR200·EWY) 시세로 계산한 참고용
              추정치입니다. 실제 KRX 야간선물 가격 및 다음 날 시가와 다를 수
              있고, 해외 정규 시장이 쉬는 주말에는 유동성이 얇아 오차가 커지거나
              움직임이 제한적일 수 있습니다. 특정 종목이나 선물의 매수·매도를
              권하지 않습니다.
            </p>
          </Fold>
        </section>
        <section className="card seo-text">
          <Fold title="자주 묻는 질문">
            {NIGHT_FAQ.map(([q, a]) => (
              <div key={q}>
                <h3>{q}</h3>
                <p>{a}</p>
              </div>
            ))}
          </Fold>
          <Fold title="야간선물 관련 페이지">
            <p className="muted small-note">
              종목별 밤사이 가격:{" "}
              <Link href="/night/samsung-electronics">삼성전자 야간 시세</Link>{" "}
              · <Link href="/night/sk-hynix">SK하이닉스 야간 시세</Link>
            </p>
            <p className="muted small-note">
              야간선물 추정 가이드:{" "}
              <Link href="/guide/night-estimate">야간선물 추정 계산 방법</Link>{" "}
              ·{" "}
              <Link href="/guide/ewy-kospi">
                EWY와 코스피는 어떻게 연결되나요
              </Link>
            </p>
            <p className="muted small-note">
              함께 보는 24시간 해외 시세:{" "}
              <Link href="/live/nasdaq-100">나스닥 100 선물</Link> ·{" "}
              <Link href="/live/sp-500">S&P 500 선물</Link> ·{" "}
              <Link href="/live/ewy">EWY(한국 ETF)</Link> ·{" "}
              <Link href="/weekend-oil">주말·실시간 유가(WTI)</Link>
            </p>
            <p className="muted small-note">
              전체 시장 한눈에 보기:{" "}
              <Link href="/">코스나스 실시간 대시보드 홈</Link>
            </p>
          </Fold>
        </section>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "FAQPage",
              mainEntity: NIGHT_FAQ.map(([q, a]) => ({
                "@type": "Question",
                name: q,
                acceptedAnswer: { "@type": "Answer", text: a },
              })),
            }),
          }}
        />
      </>
    );
  }

  return (
    <>
      <h1 className="sr-only">
        코스나스 - 국내외 증시·선물·환율 실시간 금융 대시보드
      </h1>
      <NightBoard
        heading="h2"
        promo={<UsHoldersPromo items={promoItems()} />}
      />
      <AdSlot slot={AD_SLOTS.board} />
      <section className="card seo-text">
        <Fold title="코스나스 대시보드 안내">
          <p>
            코스나스 홈은 코스피200 야간선물 추정, 나스닥 100·S&P 500 해외 시세,
            원/달러 환율, 국제유가(WTI), 주요 경제지표와 일정을 한 화면에 모아
            보는 실시간 금융 대시보드입니다. 상단 &lsquo;카드 편집&rsquo;으로
            관심 종목·지수·원자재를 추가하거나 순서를 바꿀 수 있으며, 카드를
            누르면 전용 상세 화면으로 바로 이동합니다.
          </p>
          <p>
            시간대별 야간선물 차트와 주간 종가·기준가 대비 등락률, 계산 원리는{" "}
            <Link href="/night">
              코스피200 야간선물 실시간 추정 · 차트 보기
            </Link>
            에서 전용으로 확인할 수 있습니다. 국내 업종 순환매와 조건검색은{" "}
            <Link href="/kr">국내 증시</Link>, 미국 정규장 섹터는{" "}
            <Link href="/us">미국 증시</Link>, 발표 예상치와 결과는{" "}
            <Link href="/econ">경제지표</Link>와{" "}
            <Link href="/schedule">주요 일정</Link>, 글로벌 대가의 보유 종목은{" "}
            <Link href="/investors">유명 투자자 포트폴리오</Link>, 지표 해설은{" "}
            <Link href="/guide">투자 가이드</Link>로 이어집니다.
          </p>
          <p>
            대시보드의 해외 무기한선물 시세와 추정 지표는 시장 흐름 파악을 돕는
            참고 정보이며, 특정 종목이나 금융상품의 매수·매도를 권하지 않습니다.
          </p>
        </Fold>
        {FOMO_VISIBLE && (
          <Fold title="국장 FOMO 지수(추정)는 어떻게 계산하나요">
            <p>
              공포·탐욕 지수 아래의 국장 FOMO 지수는 며칠째 오르는 장에서 추격
              매수 분위기가 얼마나 강한지 KosNas가 일봉으로 직접 계산한
              추정치입니다. 공포·탐욕 지수는 125일선·52주 위치처럼 긴 기간을
              봐서 반등 초입의 짧은 쏠림을 늦게 잡기 때문에 짧은 기간과 쏠림만
              따로 봅니다. 네 항목을 지난 1년 안의 백분위(0~100)로 바꿔 가중
              합하고, 높을수록 FOMO가 강하다는 뜻입니다.
            </p>
            <p>
              ① 단기 추격 30%: 코스피200의 5일 수익률·5일선 이격도·연속 상승일 ②
              거래대금 30%: 거래대금 상위 300종목 합계가 직전 20일 평균의 몇
              배인지 ③ 레버리지 25%: 레버리지 ETF 거래대금이 레버리지·인버스 ETF
              합계에서 차지하는 비율 ④ 급등 확산 15%: 거래대금 상위 50종목 중 3%
              넘게 오른 비율과 10% 넘게 오른 종목 수. 하락장에서도 거래대금은
              늘어나므로 ②는 그날 지수가 오르고 고가 근처에서 끝났을 때만 온전히
              반영하고, 내린 날에는 최대 10분의 1까지 줄입니다.
            </p>
            <p>
              가중치는 검증한 값이 아니며, 지금 거래가 많은 종목으로 과거까지
              계산해 과거 값은 실제보다 조금 다를 수 있습니다. 거래대금은 종가 ×
              거래량으로 어림합니다. 16:20쯤 국장 종가로 하루 한 번 계산하고
              장중에는 바뀌지 않습니다. 0~24 팝콘, 25~44 솔깃, 45~55 들썩, 56~75
              복통, 76~100 벼거(벼락거지)로 나눕니다. 과거 시세로 만든 참고
              지표이며 매수·매도를 권하지 않습니다.
            </p>
          </Fold>
        )}
        {/* 허브 아래 링크 줄은 길어 접어 둔다(2026-12-01 SK). 링크는 HTML에 그대로 남아 검색엔진이 읽는다 */}
        <Fold title="전용 화면 바로가기">
          <p className="muted small-note">
            핵심 시장 허브:{" "}
            <Link href="/night">
              코스피200 야간선물 실시간 추정 · 차트 보기
            </Link>{" "}
            · <Link href="/kr">국내 증시</Link> ·{" "}
            <Link href="/us">미국 증시</Link> ·{" "}
            <Link href="/econ">경제지표</Link> ·{" "}
            <Link href="/schedule">주요 일정</Link> ·{" "}
            <Link href="/investors">유명 투자자</Link> ·{" "}
            <Link href="/guide">투자 가이드</Link>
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
          <SiteLinks />
        </Fold>
      </section>
    </>
  );
}
