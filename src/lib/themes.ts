/**
 * 테마 관련주 페이지(/kr/theme/{id}). 업종 분류로는 한 칸에 모이지 않지만 '로봇 관련주'처럼
 * 묶어 찾는 종목들이다. 종목 목록은 collector/themes.py 가 고르고 값은 src/data/kr-themes.json 에 있다.
 * 검색어는 네이버 키워드 도구(2026-10-28): 로봇관련주 7,740 · ESS관련주 6,010 · 원전관련주 5,800 · 양자컴퓨터관련주 4,300(월간).
 */
import raw from "@/data/kr-themes.json";
import { capText } from "./screens";
import { signed } from "./sectors";

export interface ThemeStock {
  code: string;
  name: string;
  market: string;
  rs: number | null;
  close: number;
  chg: number | null;
  fromHigh: number | null;
  above50: boolean;
  capEok: number;
  base: boolean;
  industry: string | null;
  r: Record<string, number | null>;
  note: string;
  medValEok?: number | null;
  minValEok?: number | null;
  volRatio?: number | null;
  earnP?: string | null;
  opEok?: number | null;
  netEok?: number | null;
  revYoY?: number | null;
}

export interface Theme {
  id: string;
  name: string;
  /** 제목에 붙이는 다른 이름 */
  alias?: string;
  /** 검색 결과 CTR 개선용 맞춤 제목(없으면 기본 형식 사용) */
  seoTitle?: string;
  /** 검색어(붙여 쓴 것·띄어 쓴 것) */
  keywords: string[];
  /** 이 테마가 무엇인지(본문 첫 설명) */
  about: string;
  /** 무엇이 주가를 움직이나(접힌 설명) */
  drivers: string;
  /** 함께 볼 섹터·산업 페이지 */
  related: [name: string, path: string][];
}

export const THEMES: Theme[] = [
  {
    id: "robot",
    name: "로봇",
    alias: "휴머노이드",
    seoTitle: "로봇 관련주·휴머노이드 대장주 - 시총과 주가 비교",
    keywords: ["로봇 관련주", "로봇관련주", "로봇 대장주", "로봇대장주", "로봇주", "휴머노이드 관련주", "협동로봇 관련주", "감속기 관련주", "로봇 테마"],
    about:
      "로봇 관련주는 산업용·협동로봇과 휴머노이드를 만드는 회사, 그리고 로봇에 들어가는 감속기·모터·구동기·제어기 같은 부품 회사를 묶은 것입니다. 업종 분류로는 기계·전력기기·전자부품에 흩어져 있어 섹터 표만으로는 한눈에 보이지 않습니다.",
    drivers:
      "로봇 관련주는 실적보다 기대가 먼저 움직이는 경우가 많습니다. 해외 휴머노이드 발표, 대기업의 로봇 회사 지분 투자, 정부 지원 정책 소식에 한꺼번에 오르고, 기대가 식으면 함께 빠집니다. 완제품(로봇) 회사와 부품(감속기·모터) 회사는 수주가 나는 시점이 달라 같은 날에도 다르게 움직일 수 있습니다.",
    related: [
      ["기계 섹터", "/kr/sector/machinery"],
      ["전력기기 섹터", "/kr/sector/power"],
    ],
  },
  {
    id: "ess",
    name: "ESS",
    alias: "에너지저장장치",
    seoTitle: "ESS 관련주 순위와 주요 기업 - 배터리·전력저장장치",
    keywords: ["ESS 관련주", "ESS관련주", "ESS 대장주", "ESS대장주", "에너지저장장치 관련주", "ESS 배터리 관련주", "ESS주", "ESS 테마", "에너지저장장치 대장주"],
    about:
      "ESS(에너지저장장치) 관련주는 전기를 저장했다가 필요할 때 내보내는 대형 배터리 설비와 관련된 회사입니다. 배터리 셀·양극재 회사, 배터리를 담는 함체와 전력 변환·배전 장치, 냉각 장치, ESS 운영 회사까지 묶었습니다.",
    drivers:
      "ESS 수요는 태양광·풍력처럼 발전량이 들쭉날쭉한 전기를 저장해야 할 때, 그리고 AI 데이터센터처럼 전기를 많이 쓰는 곳에 예비 전원이 필요할 때 커집니다. 미국 전력망 투자·관세 정책, 리튬인산철(LFP) 배터리 가격, 국내외 대형 수주 소식에 함께 움직입니다.",
    related: [
      ["2차전지 섹터", "/kr/sector/battery"],
      ["전력기기 섹터", "/kr/sector/power"],
    ],
  },
  {
    id: "nuclear",
    name: "원전",
    alias: "원자력",
    seoTitle: "원전 관련주·대장주 순위 - 시가총액·거래대금·등락률",
    keywords: ["원전 관련주", "원전관련주", "원자력 관련주", "원자력관련주", "원전 대장주", "원전대장주", "원전주", "SMR 관련주", "소형모듈원전 관련주", "원전 테마", "원전주 주가", "원전건설 관련주", "한국 원전 대장주"],
    about:
      "원전 관련주는 원자력 발전소를 설계·시공·정비하는 회사와 원자로·증기발생기 같은 주기기, 계측·제어 장치, 밸브·배전반 같은 기자재를 만드는 회사를 묶은 것입니다. 대형 원전과 소형모듈원전(SMR)을 함께 다룹니다.",
    drivers:
      "원전 관련주는 해외 원전 수주(체코·중동·미국 등), 정부의 에너지 정책, AI 데이터센터 전력 수요 기대, SMR 협력 발표에 함께 움직입니다. 설계·주기기 회사는 수주 발표 때, 정비·기자재 회사는 실제 공사가 진행되는 몇 년 동안 실적에 반영되는 편입니다.",
    related: [
      ["전력기기 섹터", "/kr/sector/power"],
      ["기계 섹터", "/kr/sector/machinery"],
      ["건설·자재 섹터", "/kr/sector/construction"],
      ["유틸리티 섹터", "/kr/sector/utilities"],
    ],
  },
  {
    id: "quantum",
    name: "양자컴퓨터",
    alias: "양자암호",
    seoTitle: "양자컴퓨터 관련주 순위 - 기업별 사업과 주가 흐름",
    keywords: ["양자컴퓨터 관련주", "양자컴퓨터관련주", "양자컴퓨터 대장주", "양자컴퓨터대장주", "양자 관련주", "양자암호 관련주", "양자암호통신 관련주", "양자내성암호 관련주", "양자주", "양자암호 대장주", "양자 보안 대장주", "양자컴 대장주", "양자컴퓨터 관련 주식"],
    about:
      "국내 양자컴퓨터 관련주는 양자컴퓨터를 직접 만드는 회사라기보다 양자암호통신과 양자내성암호(양자컴퓨터로도 풀기 어려운 암호) 사업을 하는 통신·보안 회사가 대부분입니다. 통신 3사와 양자암호 장비·부품, 보안 소프트웨어·칩 회사를 묶었습니다.",
    drivers:
      "양자 관련주는 아이온큐·구글·IBM 같은 해외 양자컴퓨터 회사의 발표와 주가에 크게 반응합니다. 매출에서 양자 사업이 차지하는 몫이 작은 회사가 많아, 소식이 나온 날에는 함께 급등락하다가 다시 원래 사업 실적대로 돌아가는 일이 잦습니다.",
    related: [
      ["통신 섹터", "/kr/sector/telecom"],
      ["인터넷·소프트웨어 섹터", "/kr/sector/internet"],
    ],
  },
  {
    id: "datacenter",
    name: "AI 데이터센터",
    alias: "AI 인프라",
    keywords: ["AI 데이터센터 관련주", "AI데이터센터관련주", "AI 데이터센터 대장주", "AI데이터센터대장주", "데이터센터 관련주", "데이터센터관련주", "데이터센터 대장주", "데이터센터대장주", "AI 인프라 관련주", "데이터센터 전력 관련주", "데이터센터 냉각 관련주", "AI 전력 관련주"],
    about:
      "AI 데이터센터 관련주는 AI 서버를 들이는 데이터센터를 짓고 운영하는 회사와, 그 안에 들어가는 전력 설비(변압기·배전반·비상 발전기)·광통신 부품·서버 기판·냉각 설비를 만드는 회사를 묶은 것입니다. 업종으로는 IT 서비스·전력기기·전선·전자부품에 흩어져 있습니다.",
    drivers:
      "엔비디아 실적과 미국 빅테크의 설비 투자 계획, 데이터센터 전력 부족 소식, 국내 대형 데이터센터 착공·수주 발표에 함께 움직입니다. 운영 회사는 임대·클라우드 매출로, 전력·부품 회사는 수주 잔고로 실적에 반영되는 시점이 다릅니다.",
    related: [["전력기기 섹터", "/kr/sector/power"], ["인터넷·소프트웨어 섹터", "/kr/sector/internet"]],
  },
  {
    id: "autonomous",
    name: "자율주행",
    alias: "ADAS",
    keywords: ["자율주행 관련주", "자율주행관련주", "자율주행 대장주", "자율주행대장주", "라이다 관련주", "자율주행차 관련주", "ADAS 관련주", "로보택시 관련주", "자율주행 테마"],
    about:
      "자율주행 관련주는 차가 스스로 보고 판단하는 데 필요한 라이다·레이더·카메라 같은 센서, 영상 처리·차량용 반도체, 운전자 보조 시스템(ADAS)과 차량 소프트웨어를 만드는 회사를 묶은 것입니다.",
    drivers:
      "테슬라 로보택시·FSD 소식, 웨이모 등 해외 자율주행 서비스 확대, 국내 자율주행 규제 완화와 시범 사업 발표에 함께 움직입니다. 완성차 납품 계약이 실제 매출로 이어지기까지 몇 년이 걸려, 소형 센서·반도체 회사는 기대에 따라 크게 오르내립니다.",
    related: [["자동차 섹터", "/kr/sector/auto"], ["전자부품·장비 섹터", "/kr/sector/electronics"]],
  },
  {
    id: "obesity",
    name: "비만치료제",
    alias: "GLP-1",
    keywords: ["비만치료제 관련주", "비만치료제관련주", "비만치료제 대장주", "비만치료제대장주", "비만약 관련주", "비만약관련주", "비만약 대장주", "비만약대장주", "GLP-1 관련주", "GLP-1관련주", "GLP-1 대장주", "GLP-1대장주", "위고비 관련주", "마운자로 관련주", "비만 신약 관련주"],
    about:
      "비만치료제 관련주는 위고비·마운자로 같은 GLP-1 계열 비만 치료제를 개발하거나, 먹는 약·한 달에 한 번 맞는 주사·붙이는 패치처럼 투약을 편하게 하는 제형 기술을 가진 제약·바이오 회사를 묶은 것입니다.",
    drivers:
      "노보 노디스크·일라이 릴리의 임상 결과와 판매 실적, 국내 회사의 임상 진입·기술 수출 계약 소식에 함께 움직입니다. 아직 매출이 나지 않는 개발 단계 회사가 많아 임상 결과 하나에 주가가 크게 바뀝니다.",
    related: [["제약·바이오 섹터", "/kr/sector/pharma"]],
  },
  {
    id: "crypto",
    name: "가상자산",
    alias: "비트코인·스테이블코인",
    keywords: ["가상자산 관련주", "가상자산관련주", "가상자산 대장주", "가상자산대장주", "비트코인 관련주", "비트코인관련주", "비트코인 대장주", "비트코인대장주", "스테이블코인 관련주", "스테이블코인관련주", "스테이블코인 대장주", "스테이블코인대장주", "코인 관련주", "코인관련주", "코인 대장주", "코인대장주", "원화 스테이블코인 관련주", "업비트 관련주", "두나무 관련주", "가상화폐 관련주"],
    about:
      "가상자산 관련주는 국내 가상자산 거래소(업비트 운영사 두나무) 지분을 가진 회사, 블록체인 사업을 하는 게임 회사, 원화 스테이블코인이나 가상자산 결제를 추진하는 간편결제·전자결제 회사를 묶은 것입니다. 국내 증시에는 가상자산을 직접 보유해 실적이 움직이는 회사가 거의 없습니다.",
    drivers:
      "비트코인 가격, 미국·국내의 가상자산·스테이블코인 법안과 규제 소식, 거래소 거래량에 함께 움직입니다. 지분을 가진 회사는 거래소 실적에 따라, 결제 회사는 스테이블코인 제도가 실제로 시행되는지에 따라 실적과 연결되는 정도가 다릅니다.",
    related: [["금융 섹터", "/kr/sector/finance"], ["인터넷·소프트웨어 섹터", "/kr/sector/internet"]],
  },
  {
    id: "glass",
    name: "유리기판",
    alias: "글라스 기판",
    keywords: ["유리기판 관련주", "유리기판관련주", "유리기판 대장주", "유리기판대장주", "글라스기판 관련주", "글라스기판관련주", "글라스기판 대장주", "글라스기판대장주", "유리 기판 관련주", "TGV 관련주", "반도체 유리기판 관련주"],
    about:
      "유리기판 관련주는 반도체 칩을 올리는 패키지 기판을 플라스틱 대신 유리로 만드는 기술과 관련된 회사입니다. 유리기판을 직접 만드는 회사와 유리에 미세한 구멍을 뚫는(TGV) 레이저 장비, 유리 식각·가공, 공정 소재와 검사 장비 회사를 묶었습니다.",
    drivers:
      "인텔·AMD 같은 칩 회사의 유리기판 채택 계획, 국내 회사의 시제품 공급·양산 일정 발표에 함께 움직입니다. 양산 전 단계라 실적보다 일정 소식이 주가를 먼저 움직이고, 일정이 늦어지면 함께 빠집니다.",
    related: [["반도체 섹터", "/kr/sector/semis"], ["전자부품·장비 섹터", "/kr/sector/electronics"]],
  },
  {
    id: "space",
    name: "우주항공",
    alias: "위성·발사체",
    keywords: ["우주항공 관련주", "우주항공관련주", "우주항공 대장주", "우주항공대장주", "우주 관련주", "우주관련주", "우주 대장주", "우주대장주", "위성 관련주", "위성관련주", "위성 대장주", "위성대장주", "발사체 관련주", "발사체관련주", "발사체 대장주", "발사체대장주", "스페이스X 관련주", "누리호 관련주", "저궤도 위성 관련주", "우주산업 관련주"],
    about:
      "우주항공 관련주는 발사체(로켓)와 엔진, 지구 관측·통신 위성, 위성 통신 단말과 안테나, 위성 지상국, 항공기·우주용 부품과 특수 합금을 만드는 회사를 묶은 것입니다. 업종으로는 항공·우주와 통신장비·금속에 흩어져 있습니다.",
    drivers:
      "스페이스X 등 해외 우주 기업의 상장·발사 소식, 누리호 같은 국내 발사 일정, 저궤도 위성 통신 확대, 정부 우주 예산과 위성 사업 수주에 함께 움직입니다. 위성·발사체 사업은 매출 규모가 아직 작은 회사가 많아 발사 성공·실패 소식에 크게 반응합니다.",
    related: [["방산·항공 섹터", "/kr/sector/defense"], ["기계 섹터", "/kr/sector/machinery"]],
  },
];

const DATA = raw as {
  asof: string;
  sparkFrom: string | null;
  marketRet?: Record<string, number | null>;
  themes: Record<string, { stocks: ThemeStock[]; ret: Record<string, number | null> }>;
};

export const themeAsof = DATA.asof;
export const themeSparkFrom = DATA.sparkFrom ?? undefined;
export const themeMarketRet = DATA.marketRet ?? {};

export const findTheme = (id: string) => THEMES.find((t) => t.id === id);

/** 시총 큰 순 종목과 테마 평균 등락률(종목 단순 평균) */
export const themeData = (id: string) => DATA.themes[id] ?? { stocks: [], ret: {} };

/** '로봇(휴머노이드)' */
export const themeLabel = (t: Theme) => (t.alias ? `${t.name}(${t.alias})` : t.name);

/** 검색 결과 제목: 핵심 테마는 맞춤 제목, 나머지는 시총·거래대금·등락률 기준 명시 */
export const themeSeoTitle = (t: Theme, count: number) => t.seoTitle ?? `${themeLabel(t)} 관련주 순위 ${count}종목 - 시총·거래대금·등락률`;

/** 거래대금(억원) 짧은 표기 */
export const valText = (eok: number | null | undefined) => {
  if (eok == null) return null;
  if (eok >= 10_000) return `${(eok / 10_000).toFixed(1)}조`;
  if (eok >= 10) return `${Math.round(eok).toLocaleString()}억`;
  return `${eok.toFixed(1)}억`;
};

/** 테마 내 객관적 분포 통계(상승/하락 수, 상위 편중도, 기준별 상위 3종목, 흑자/적자, 저유동성) */
export function themeStats(stocks: ThemeStock[]) {
  const totalCap = stocks.reduce((s, x) => s + (x.capEok || 0), 0);
  const byCap = [...stocks].sort((a, b) => (b.capEok || 0) - (a.capEok || 0));
  const top3Cap = byCap.slice(0, 3).reduce((s, x) => s + (x.capEok || 0), 0);
  const top3CapShare = totalCap > 0 ? Math.round((top3Cap / totalCap) * 1000) / 10 : null;
  const byVal = [...stocks].filter((s) => s.medValEok != null).sort((a, b) => (b.medValEok ?? 0) - (a.medValEok ?? 0));
  const byRet20 = [...stocks].filter((s) => s.r["20"] != null).sort((a, b) => (b.r["20"] ?? 0) - (a.r["20"] ?? 0));
  const upToday = stocks.filter((s) => (s.chg ?? 0) > 0).length;
  const downToday = stocks.filter((s) => (s.chg ?? 0) < 0).length;
  const up20 = stocks.filter((s) => (s.r["20"] ?? 0) > 0).length;
  const down20 = stocks.filter((s) => (s.r["20"] ?? 0) < 0).length;
  const withOp = stocks.filter((s) => s.opEok != null);
  const profitCount = withOp.filter((s) => (s.opEok ?? 0) > 0).length;
  const lossCount = withOp.filter((s) => (s.opEok ?? 0) < 0).length;
  const lowLiqCount = stocks.filter((s) => s.medValEok != null && s.medValEok < 10).length;
  return {
    totalCap,
    top3CapShare,
    byCap: byCap.slice(0, 3),
    byVal: byVal.slice(0, 3),
    byRet20: byRet20.slice(0, 3),
    upToday,
    downToday,
    up20,
    down20,
    profitCount,
    lossCount,
    withOpCount: withOp.length,
    lowLiqCount,
  };
}

/** 자주 묻는 질문(본문과 FAQPage 구조화 데이터가 같이 쓴다) */
export function themeFaq(t: Theme): [string, string][] {
  const { stocks, ret } = themeData(t.id);
  const st = themeStats(stocks);
  const out: [string, string][] = [];
  if (st.byCap.length) {
    const valPart = st.byVal.length
      ? ` 최근 20거래일 거래대금 중앙값 기준으로는 ${st.byVal.map((s) => `${s.name}(${valText(s.medValEok)})`).join(", ")} 순입니다.`
      : "";
    const retPart = st.byRet20.length ? ` 최근 20거래일 수익률 상위 종목은 ${st.byRet20[0].name}(${signed(st.byRet20[0].r["20"])}%)입니다.` : "";
    out.push([
      `${t.name} 대장주는 어떤 기준으로 보나요?`,
      `'대장주'는 공식 용어가 아니라 보는 기준마다 다릅니다(${DATA.asof} 종가). 시가총액 기준 상위는 ${st.byCap
        .map((s) => `${s.name}(${capText(s.capEok)}, ${s.note})`)
        .join(", ")} 순이며,${valPart}${retPart} 복합 대기업은 시가총액이 커도 해당 테마 매출 비중이 작을 수 있어, 종목별 관련 사업과 거래대금을 함께 비교해야 합니다.`,
    ]);
  }
  out.push([
    `${t.name} 관련주는 몇 종목인가요?`,
    `코스나스가 공시된 사업 내용을 보고 고른 ${t.name} 관련주는 ${stocks.length}종목입니다(${DATA.asof} 기준).${
      ret["20"] != null ? ` 최근 20거래일 종목 단순 평균 등락률은 ${signed(ret["20"])}%이며, 상승 ${st.up20}종목·하락 ${st.down20}종목입니다.` : ""
    }`,
  ]);
  out.push([
    "관련주는 어떻게 골랐나요?",
    "회사의 사업보고서와 공시에 적힌 사업 내용에 그 테마의 제품·서비스가 있는 코스피·코스닥 보통주를 골랐습니다. 테마 매출 비중이 작은 회사나 일 거래대금이 10억 미만인 소형주도 포함될 수 있으니 종목별 '관련 사업'과 거래대금·실적을 함께 보세요. 특정 종목의 매수·매도를 권하지 않습니다.",
  ]);
  return out;
}
