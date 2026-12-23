import Link from "next/link";
import { AdSlot } from "./AdSlot";
import { AD_SLOTS } from "@/lib/ad-slots";
import { BottomTabs } from "./BottomTabs";
import { CaptureArea } from "./CaptureArea";
import { FlowTable } from "./FlowTable";
import { SectorBoard } from "./SectorBoard";
import { SiteFooter, SiteHeader } from "./SiteHeader";
import { periodText } from "@/lib/earnings";
import { THEMES, themeData, themeLeaders, themePeriod, themeStats } from "@/lib/themes";
import { capLeaders, signed, sectorData, type Breadth, type Market, type SectorData } from "@/lib/sectors";

export function SampleNotice({ asof }: { asof: string }) {
  return <p className="notice">지금 숫자는 화면 확인용 표본입니다({asof} 기준 가짜 값). 종목 이름만 실제예요.</p>;
}

function BreadthCard({ breadth }: { breadth: Record<string, Breadth> }) {
  return (
    <section className="card">
      <h2 className="card-title">시장 폭</h2>
      <div className="breadth">
        {Object.entries(breadth).map(([m, b]) => (
          <div key={m}>
            <h3>{m === "KOSPI" ? "코스피" : "코스닥"}</h3>
            <p>
              <span className="up">상승 {b.up.toLocaleString()}</span> · <span className="down">하락 {b.down.toLocaleString()}</span>
            </p>
            <p>50일선 위 {b.above50}%</p>
            <p>52주 신고가 {b.newHighs.toLocaleString()}종목</p>
          </div>
        ))}
      </div>
      <p className="muted small-note">
        보통주 기준입니다.{" "}
        <Link href="/guide/breadth" className="inline-link">
          시장 폭이란
        </Link>
      </p>
    </section>
  );
}

/** 섹터 순환 본문(머리·바닥 없이). /kr은 하단탭(섹터 순위·순환매 지도·테마)으로 나눈다 */
export function MarketContent({ market }: { market: Market }) {
  const data = sectorData(market);
  // 화면 위쪽 카드에는 종목 목록이 필요 없다(페이지 크기를 줄인다)
  const light = {
    ...data,
    sectors: data.sectors.map((s) => ({ ...s, stocks: [] })),
  };
  const kr = market === "kr";
  const head = (
    <>
      <h1 className="page-title">{kr ? "코스피·코스닥" : "미국 증시"} 섹터 순위와 순환매</h1>
      <p className="lead">
        어느 업종에 돈이 몰리고 어느 업종에서 빠지는지(순환매), 섹터별 등락률과 강도, 섹터 순위를 매일 장 마감 자료로 계산해 보여줍니다.{" "}
        <span className="muted">{data.asof} 종가 기준</span>
      </p>
      {data.sample && <SampleNotice asof={data.asof} />}
    </>
  );
  const rank = (
    <CaptureArea
      name={`${market}-sectors`}
      stamp={`${data.asof} 종가 기준`}
      heading={kr ? "코스피·코스닥 섹터 순위" : "미국 섹터 순위"}
      title={kr ? "코스피·코스닥 섹터 순환" : "미국 증시 섹터 순환"}
      url={`https://kosnas.com/${market}`}
      foot="섹터별 강도와 그 변화 · 장 마감 자료로 계산"
      dock={kr}
    >
      {!data.sample && <FlowTable data={light} />}
    </CaptureArea>
  );
  if (!kr)
    return (
      <>
        {head}
        {rank}
        <SectorBoard data={light} />
        {data.breadth && <BreadthCard breadth={data.breadth} />}
        {!data.sample && <SectorIndex data={data} />}
        <AdSlot slot={AD_SLOTS.board} />
      </>
    );
  return (
    <BottomTabs
      label="국장 화면"
      tabs={[
        {
          id: "rank",
          name: "섹터 순위",
          icon: "rank",
          panel: (
            <>
              {head}
              {rank}
              {!data.sample && <SectorIndex data={data} />}
              <AdSlot slot={AD_SLOTS.board} />
            </>
          ),
        },
        {
          id: "map",
          name: "순환매 지도",
          icon: "map",
          panel: (
            <>
              <CaptureArea
                name="kr-rotation"
                stamp={`${data.asof} 종가 기준`}
                heading="코스피·코스닥 섹터 순환매 지도"
                title="코스피·코스닥 섹터 순환매 지도"
                url="https://kosnas.com/kr#map"
                foot="섹터 강도와 그 변화 · 장 마감 자료로 계산"
                dock
              >
                <SectorBoard data={light} />
                {data.breadth && <BreadthCard breadth={data.breadth} />}
              </CaptureArea>
            </>
          ),
        },
        {
          id: "theme",
          name: "테마·대장주",
          icon: "tag",
          panel: (
            <>
              {!data.sample && (
                <CaptureArea
                  name="kr-themes"
                  stamp={`${data.asof} 종가 기준`}
                  heading="테마·섹터 대장주"
                  title="테마·섹터 대장주"
                  url="https://kosnas.com/kr#theme"
                  foot="테마는 분기 영업이익, 섹터는 장 마감 자료로 계산"
                  dock
                >
                  <ThemeIndex />
                  <SectorLeaders data={data} />
                </CaptureArea>
              )}
            </>
          ),
        },
      ]}
    />
  );
}

/** 모든 섹터 이름과 5·20일 등락률. 섹터 이름으로 찾아온 사람이 바로 그 섹터로 가게 한다 */
function SectorIndex({ data }: { data: SectorData }) {
  const where = data.market === "kr" ? "국장" : "미장";
  const ranked = [...data.sectors].sort((a, b) => (b.ret[20] ?? -Infinity) - (a.ret[20] ?? -Infinity));
  return (
    <section className="card">
      <h2 className="card-title">
        {where} 섹터 등락률 <span className="muted">20일 등락률 순 · {data.asof} 종가</span>
      </h2>
      <ol className="sector-index">
        {ranked.map((s) => (
          <li key={s.id}>
            <Link href={`/${data.market}/sector/${s.id}`}>{s.name} 섹터</Link>
            <span className="muted">
              {" "}
              5일 <span className={(s.ret[5] ?? 0) >= 0 ? "up" : "down"}>{signed(s.ret[5])}%</span> · 20일{" "}
              <span className={(s.ret[20] ?? 0) >= 0 ? "up" : "down"}>{signed(s.ret[20])}%</span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** 업종 분류로는 흩어진 테마 관련주 페이지로 가는 길. 테마마다 직접 고른 대장주를 함께 */
function ThemeIndex() {
  return (
    <section className="card">
      <h2 className="card-title">
        테마 관련주·대장주 <span className="muted">{periodText(themePeriod)} 영업이익</span>
      </h2>
      <ul className="lead-index">
        {THEMES.map((t) => {
          const st = themeStats(themeData(t.id));
          return (
            <li key={t.id}>
              <Link href={`/kr/theme/${t.id}`} className="lead-row">
                <span className="lead-head">
                  <b>{t.name} 관련주</b>
                  <span className="num muted">
                    흑자 {st.profit} · 적자 {st.loss}
                  </span>
                </span>
                <small className="muted">대장주 {themeLeaders(t).slice(0, 3).map((s) => s.name).join(" · ")}</small>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** 섹터마다 시가총액 상위 3종목(대장주). 'OO 대장주'로 찾아온 사람이 섹터 페이지로 가게 한다 */
function SectorLeaders({ data }: { data: SectorData }) {
  const rows = data.sectors.map((s) => ({ s, top: capLeaders(s.stocks) })).filter((x) => x.top.length);
  if (!rows.length) return null;
  return (
    <section className="card">
      <h2 className="card-title">
        섹터별 대장주 <span className="muted">시가총액 순 · {data.asof} 종가</span>
      </h2>
      <ul className="lead-index">
        {rows.map(({ s, top }) => (
          <li key={s.id}>
            <Link href={`/kr/sector/${s.id}`} className="lead-row">
              <span className="lead-head">
                <b>{s.name} 대장주</b>
                <span className={`num ${(s.ret[20] ?? 0) >= 0 ? "up" : "down"}`}>20일 {signed(s.ret[20])}%</span>
              </span>
              <small className="muted">{top.map((x) => x.name).join(" · ")}</small>
            </Link>
          </li>
        ))}
      </ul>
      <p className="muted small-note">기본 필터를 통과한 종목 가운데 시가총액이 큰 순서입니다. 섹터를 누르면 산업별 대장주와 전체 종목이 나옵니다.</p>
    </section>
  );
}

export function MarketPage({ market }: { market: Market }) {
  return (
    <div className="shell">
      <SiteHeader active={market} />
      <main className="stack">
        <MarketContent market={market} />
      </main>
      <SiteFooter />
    </div>
  );
}
