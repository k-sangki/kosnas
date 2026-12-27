/**
 * 국내 섹터 페이지의 자료: 소속 종목·대장주·분기 실적. 매일 collector/sector_earnings.py가 다시 쓴다.
 * 숫자는 모두 DART 분기 실적이고 시세는 쓰지 않는다.
 *
 * 자료가 커서 import하지 않고 빌드 때 파일로 읽는다(import하면 Worker가 무료 한도 3MB를 넘는다, 2026-12-27).
 * 이 모듈을 쓰는 화면은 모두 빌드 때 만드는 정적 페이지여야 한다. 실행 중에는 파일이 없다.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { earnStats, eokText, periodText, revYoY, type Quarter } from "./earnings";

type RawQuarter = [string, ...(number | null)[]];
interface RawStock {
  c: string;
  n: string;
  m: string;
  i: string | null;
  q: RawQuarter[];
}

export interface EarnStock {
  code: string;
  name: string;
  market: string;
  /** 산업 이름 */
  note: string;
  ind: string | null;
  q: Quarter[];
}

export interface EarnSector {
  id: string;
  name: string;
  intro: string;
  industries: { id: string; name: string }[];
  /** 최근 분기 영업이익 큰 순 */
  stocks: EarnStock[];
  leaders: (EarnStock & { why: string })[];
}

interface RawData {
  updated: string;
  period: string;
  sectors: { id: string; name: string; intro: string; industries: { id: string; name: string }[]; leaders: [string, string][]; stocks: RawStock[] }[];
}

interface Loaded {
  updated: string;
  /** 가장 최근 분기 '2026.3Q' */
  period: string;
  sectors: EarnSector[];
}

let loaded: Loaded | undefined;

/** 섹터 실적 자료(한 번만 읽는다) */
export function sectorEarnings(): Loaded {
  if (loaded) return loaded;
  const raw = JSON.parse(readFileSync(join(process.cwd(), "src/data/kr-sector-earnings.json"), "utf8")) as RawData;
  const sectors = raw.sectors.map((s) => {
    const ind = new Map(s.industries.map((i) => [i.id, i.name]));
    const stocks = s.stocks.map((x) => ({
      code: x.c,
      name: x.n,
      market: x.m,
      ind: x.i,
      note: (x.i && ind.get(x.i)) || s.name,
      q: x.q.map(([p, rev, op, net, rev0, op0]) => ({ p, rev, op, net, rev0, op0 })),
    }));
    return {
      ...s,
      stocks,
      leaders: s.leaders.flatMap(([code, why]) => {
        const x = stocks.find((y) => y.code === code);
        return x ? [{ ...x, why }] : [];
      }),
    };
  });
  return (loaded = { updated: raw.updated, period: raw.period, sectors });
}

export const findEarnSector = (id: string) => sectorEarnings().sectors.find((s) => s.id === id);

/** 은행·보험은 '매출'을 내지 않아 금융은 영업이익·순이익으로만 비교한다 */
export const noRevenue = (id: string) => id === "finance";

/** 매출 증가율 순위에 넣는 최소 분기 매출(억원). 매출이 거의 없던 회사가 몇 십 배로 나오는 것을 막는다 */
export const GROWTH_MIN = 100;

export const sectorStats = (s: EarnSector) => earnStats(s.stocks, sectorEarnings().period, GROWTH_MIN);

export interface Rates {
  p: string;
  /** 영업이익 흑자 비율·매출이 전년보다 는 비율·영업이익이 전년보다 는 비율(%) */
  profit: number | null;
  revUp: number | null;
  opUp: number | null;
}

const rate = (xs: boolean[]) => (xs.length ? Math.round((xs.filter(Boolean).length / xs.length) * 100) : null);

function ratesOf(s: EarnSector, p: string): Rates {
  const q = s.stocks.flatMap((x) => x.q.filter((y) => y.p === p));
  return {
    p,
    profit: rate(q.filter((x) => x.op != null).map((x) => x.op! > 0)),
    revUp: noRevenue(s.id) ? null : rate(q.map(revYoY).filter((g) => g != null).map((g) => g! > 0)),
    opUp: rate(q.filter((x) => x.op != null && x.op0 != null).map((x) => x.op! > x.op0!)),
  };
}

/** 최근 다섯 분기의 섹터 실적 비율(최근 분기부터) */
export function sectorRates(s: EarnSector): Rates[] {
  const ps = [...new Set(s.stocks.flatMap((x) => x.q.map((q) => q.p)))].sort().reverse().slice(0, 5);
  return ps.map((p) => ratesOf(s, p));
}

/** 최근 분기 비율이 섹터 가운데 몇 번째인가(높은 순, 같으면 같은 순위) */
export function rateRank(s: EarnSector, k: "profit" | "revUp" | "opUp") {
  const all = sectorEarnings().sectors.map((x) => ratesOf(x, sectorEarnings().period)[k]).filter((v): v is number => v != null);
  const v = ratesOf(s, sectorEarnings().period)[k];
  return v == null ? null : { n: all.filter((x) => x > v).length + 1, of: all.length };
}

/** 자주 묻는 질문(본문과 FAQPage 구조화 데이터가 같이 쓴다) */
export function sectorFaq(s: EarnSector): [string, string][] {
  const st = sectorStats(s);
  const period = periodText(sectorEarnings().period);
  return [
    [
      `${s.name} 대장주는 어떤 종목인가요?`,
      `코스나스는 사업 내용으로 볼 때 ${s.name} 섹터를 대표하는 기업으로 ${s.leaders.map((x) => `${x.name}(${x.why})`).join(", ")}를 꼽습니다. '대장주'는 공식 용어가 아니라 보는 기준마다 다릅니다.${
        st.byOp.length ? ` ${period} 영업이익으로 줄을 세우면 ${st.byOp.map((x) => `${x.s.name}(${eokText(x.q.op)})`).join(", ")} 순입니다.` : ""
      }`,
    ],
    [
      `${s.name} 섹터에는 어떤 종목이 있나요?`,
      `코스피·코스닥 보통주 ${s.stocks.length}종목이 들어 있습니다.${
        s.industries.length > 1
          ? ` 산업별로는 ${s.industries.map((i) => `${i.name} ${s.stocks.filter((x) => x.ind === i.id).length}종목`).join(", ")}입니다.`
          : ""
      } ${period} 영업이익이 흑자인 곳은 ${st.profit}종목, 적자인 곳은 ${st.loss}종목입니다.`,
    ],
    [
      "섹터는 어떻게 나눴나요?",
      "회사가 공시한 주된 업종을 바탕으로 나누고, 업종 이름과 실제 사업이 다른 회사는 사업보고서의 사업 내용에 맞춰 옮겼습니다. 여러 사업을 하는 회사도 한 섹터에만 넣기 때문에 다른 곳의 분류와 다를 수 있습니다. 특정 종목의 매수·매도를 권하지 않습니다.",
    ],
  ];
}
