"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { Fold } from "./Fold";
import { useRouter } from "next/navigation";
import { REF_RULES, boardState, sparkEnd, type NightData } from "@/lib/night";
import { NIGHT_STOCKS } from "@/lib/night-stocks";
import { TvWidget } from "./TvWidget";

/**
 * 대시보드의 작은 카드들. 무기한선물 카드는 야간 추정과 같은 자료(/api/night)로 그리고,
 * 그 밖의 시세는 트레이딩뷰 위젯이 직접 보여 준다(값을 받거나 저장하지 않는다).
 * 어떤 카드를 어떤 순서로 볼지는 이 브라우저에만 저장한다.
 */
/** 카드 넣기 목록에서 묶는 분류 */
const GROUPS = ["국내", "미국 지수", "미국 종목", "원자재", "환율·금리", "코인"] as const;
type Group = (typeof GROUPS)[number];

type Tile = { id: string; label: string; group: Group; /** 검색에 함께 쓰는 다른 이름 */ alias?: string } & (
  | { kind: "hl"; coin: string; sub: string; unit?: "₩" | "$" }
  | { kind: "tv"; symbol: string; unit?: "$"; digits?: number; /** 금리처럼 % 값이라 등락을 %p로 */ pt?: boolean }
  /** 코스피 야간선물 추정(/api/night 본값). 2026-12-07 SK: 첫 화면의 큰 추정 카드를 작은 카드 하나로 */
  | { kind: "night"; sub: string }
);

const XSUB = "무기한선물 · 주말에도 거래";

const TILES: Tile[] = [
  { id: "NIGHT", label: "코스피 야간선물", group: "국내", kind: "night", sub: "실시간 추정", alias: "야선 코스피200 선물" },
  { id: "SMSN", label: "삼성전자", group: "국내", kind: "hl", coin: "SMSN", unit: "₩", sub: "무기한선물 · 원화 환산" },
  { id: "SKHX", label: "SK하이닉스", group: "국내", kind: "hl", coin: "SKHX", unit: "₩", sub: "무기한선물 · 원화 환산", alias: "하이닉스" },
  { id: "EWY", label: "EWY(한국 ETF)", group: "국내", kind: "hl", coin: "EWY", unit: "$", sub: "무기한선물 · 달러" },
  { id: "XYZ100", label: "나스닥 100 선물", group: "미국 지수", kind: "hl", coin: "XYZ100", sub: "무기한선물 · 포인트", alias: "nasdaq" },
  { id: "SP500", label: "S&P 500 선물", group: "미국 지수", kind: "hl", coin: "SP500", sub: "무기한선물 · 포인트", alias: "에스앤피" },
  { id: "KRW", label: "원/달러", group: "환율·금리", kind: "hl", coin: "KRW", unit: "₩", sub: "무기한선물", alias: "환율 달러" },
  { id: "USO", label: "유가(USO)", group: "원자재", kind: "tv", symbol: "AMEX:USO", unit: "$", alias: "원유" },
  { id: "QQQ", label: "QQQ", group: "미국 지수", kind: "tv", symbol: "NASDAQ:QQQ", unit: "$", alias: "나스닥" },
  { id: "KR200", label: "KR200", group: "국내", kind: "hl", coin: "KR200", sub: "코스피200 무기한선물 · 포인트", alias: "코스피 야간선물" },
  { id: "SPY", label: "SPY", group: "미국 지수", kind: "tv", symbol: "AMEX:SPY", unit: "$", alias: "s&p 에스앤피" },
  { id: "SOXX", label: "반도체(SOXX)", group: "미국 지수", kind: "tv", symbol: "NASDAQ:SOXX", unit: "$", alias: "필라델피아" },
  { id: "DXY", label: "달러 인덱스", group: "환율·금리", kind: "tv", symbol: "TVC:DXY", digits: 3 },
  { id: "BTC", label: "비트코인", group: "코인", kind: "hl", coin: "BTC", unit: "$", sub: XSUB, alias: "bitcoin 코인" },
  // 주말·새벽에도 거래되는 무기한선물. 등락 기준은 REF_RULES(전일 정산·미국 마감, 비트코인 09:00)
  { id: "P-CL", label: "유가(WTI) · 24시간", group: "원자재", kind: "hl", coin: "CL", unit: "$", sub: XSUB, alias: "원유 서부텍사스유" },
  { id: "P-BRENT", label: "브렌트유 · 24시간", group: "원자재", kind: "hl", coin: "BRENTOIL", unit: "$", sub: XSUB, alias: "유가 원유" },
  { id: "P-GOLD", label: "금 · 24시간", group: "원자재", kind: "hl", coin: "GOLD", unit: "$", sub: XSUB },
  { id: "P-SILVER", label: "은 · 24시간", group: "원자재", kind: "hl", coin: "SILVER", unit: "$", sub: XSUB },
  { id: "P-NVDA", label: "엔비디아", group: "미국 종목", kind: "hl", coin: "NVDA", unit: "$", sub: XSUB },
  { id: "P-TSLA", label: "테슬라", group: "미국 종목", kind: "hl", coin: "TSLA", unit: "$", sub: XSUB },
  { id: "P-MU", label: "마이크론", group: "미국 종목", kind: "hl", coin: "MU", unit: "$", sub: XSUB },
  { id: "P-TSM", label: "TSMC", group: "미국 종목", kind: "hl", coin: "TSM", unit: "$", sub: XSUB, alias: "대만" },
  { id: "P-VIX", label: "VIX(변동성)", group: "미국 지수", kind: "hl", coin: "VIX", sub: XSUB, alias: "공포지수" },
  { id: "P-DXY", label: "달러 인덱스 · 24시간", group: "환율·금리", kind: "hl", coin: "DXY", sub: XSUB },
  { id: "HYUNDAI", label: "현대차", group: "국내", kind: "hl", coin: "HYUNDAI", unit: "₩", sub: "무기한선물 · 원화 환산", alias: "현대자동차 hyundai" },
  { id: "P-SPCX", label: "스페이스X", group: "미국 종목", kind: "hl", coin: "SPCX", unit: "$", sub: XSUB, alias: "spacex 스페이스엑스 우주" },
  { id: "P-AAPL", label: "애플", group: "미국 종목", kind: "hl", coin: "AAPL", unit: "$", sub: XSUB, alias: "apple" },
  { id: "P-MSFT", label: "마이크로소프트", group: "미국 종목", kind: "hl", coin: "MSFT", unit: "$", sub: XSUB, alias: "microsoft ms" },
  { id: "P-GOOGL", label: "알파벳(구글)", group: "미국 종목", kind: "hl", coin: "GOOGL", unit: "$", sub: XSUB, alias: "google" },
  { id: "P-AMZN", label: "아마존", group: "미국 종목", kind: "hl", coin: "AMZN", unit: "$", sub: XSUB, alias: "amazon" },
  { id: "P-META", label: "메타", group: "미국 종목", kind: "hl", coin: "META", unit: "$", sub: XSUB, alias: "페이스북 facebook" },
  { id: "P-AVGO", label: "브로드컴", group: "미국 종목", kind: "hl", coin: "AVGO", unit: "$", sub: XSUB, alias: "broadcom" },
  { id: "P-COPPER", label: "구리 · 24시간", group: "원자재", kind: "hl", coin: "COPPER", unit: "$", sub: XSUB, alias: "copper 전선" },
  { id: "P-NATGAS", label: "천연가스 · 24시간", group: "원자재", kind: "hl", coin: "NATGAS", unit: "$", sub: XSUB, alias: "가스 lng" },
  { id: "P-JPY", label: "엔/달러 · 24시간", group: "환율·금리", kind: "hl", coin: "JPY", sub: XSUB, alias: "엔화 일본 환율" },
  // 야후 시세로 직접 그리는 카드(채권 시장 거래 시간에만 움직인다)
  { id: "US10Y", label: "미국 10년물 금리", group: "환율·금리", kind: "tv", symbol: "TVC:US10Y", digits: 3, pt: true, alias: "국채 금리 채권" },
];
const BY_ID = new Map(TILES.map((t) => [t.id, t]));
const DEFAULT = ["SMSN", "SKHX", "NIGHT", "XYZ100", "P-CL", "BTC"];

// ---- 이 브라우저에만 남기는 카드 목록 ----
const KEY = "kosnas:dashboard:v2";
const OLD = "kosnas:dashboard:v1";
/**
 * 기본 배치가 바뀐 것을 예전에 저장한 배치에도 한 번씩만 반영한다(그 뒤에 사용자가 바꾼 것은 건드리지 않는다).
 * 유가: 주말에 멈추는 USO·WTI(트레이딩뷰) 대신 주말에도 거래되는 WTI 무기한선물
 * default-4: 예전에 저장한 배치도 새 기본(삼성전자·SK하이닉스·나스닥 100·WTI)으로 한 번 맞춘다
 * btc-5th: 비트코인을 다섯 번째 자리에
 */
const STEPS: [string, (v: string[]) => string[]][] = [
  ["WTI", (v) => (v.includes("WTI") ? v : [...v, "WTI"])],
  ["oil-24h", (v) => (v.includes("P-CL") ? v : v.map((x) => (x === "USO" ? "P-CL" : x))).filter((x) => x !== "WTI" && x !== "USO")],
  // 기본을 네 장으로 줄였다(10년물 금리는 트레이딩뷰 위젯이 외부 사이트에 보여 주지 않아 뺐다)
  ["default-4", () => DEFAULT],
  ["btc-5th", (v) => (v.includes("BTC") ? v : [...v.slice(0, 4), "BTC", ...v.slice(4)])],
  // 야후 시세를 쓰지 않으면서(2026-12-07, 상업적 재게시 불가) 유가·금 위젯 카드는 같은 상품의 24시간 무기한선물 카드로 바꾼다
  // 첫 화면의 큰 야간선물 카드를 작은 카드로 바꾸면서(2026-12-07 SK) 삼성전자·SK하이닉스 다음 자리에 넣는다
  ["night-tile", (v) => {
    if (v.includes("NIGHT")) return v;
    const k = Math.max(v.indexOf("SMSN"), v.indexOf("SKHX"));
    return k < 0 ? ["NIGHT", ...v] : [...v.slice(0, k + 1), "NIGHT", ...v.slice(k + 1)];
  }],
  ["no-yahoo", (v) => [...new Set(v.map((x) => ({ WTI: "P-CL", BRENT: "P-BRENT", GOLD: "P-GOLD" } as Record<string, string>)[x] ?? x))]],
];
const ADDED_KEY = "kosnas:dashboard:added";
function migrate() {
  try {
    const old = localStorage.getItem(OLD);
    if (old != null) {
      if (localStorage.getItem(KEY) == null) localStorage.setItem(KEY, old);
      localStorage.removeItem(OLD);
    }
    const done = JSON.parse(localStorage.getItem(ADDED_KEY) ?? "[]") as string[];
    const todo = STEPS.filter(([k]) => !done.includes(k));
    if (!todo.length) return;
    const raw = localStorage.getItem(KEY);
    const v = raw ? (JSON.parse(raw) as unknown) : null;
    if (Array.isArray(v)) localStorage.setItem(KEY, JSON.stringify(todo.reduce((a, [, f]) => f(a), v as string[])));
    localStorage.setItem(ADDED_KEY, JSON.stringify(STEPS.map(([k]) => k)));
  } catch {}
}
const listeners = new Set<() => void>();
let memory: string | null = null; // 저장소를 못 쓰는 브라우저(사생활 보호 모드 등)
function read() {
  try {
    return localStorage.getItem(KEY) ?? memory;
  } catch {
    return memory;
  }
}
function save(ids: string[] | null) {
  memory = ids ? JSON.stringify(ids) : null;
  try {
    if (ids) localStorage.setItem(KEY, memory!);
    else localStorage.removeItem(KEY);
  } catch {}
  listeners.forEach((f) => f());
}
function subscribe(f: () => void) {
  migrate();
  listeners.add(f);
  window.addEventListener("storage", f);
  return () => {
    listeners.delete(f);
    window.removeEventListener("storage", f);
  };
}
function useIds() {
  const raw = useSyncExternalStore(subscribe, read, () => null);
  return useMemo(() => {
    try {
      const v = raw ? (JSON.parse(raw) as unknown) : null;
      if (Array.isArray(v)) return v.filter((x): x is string => typeof x === "string" && BY_ID.has(x));
    } catch {}
    return DEFAULT;
  }, [raw]);
}

/** 이름 앞 작은 심볼. 회사 로고 원본 대신 직접 그린 배지·국기·아이콘이다 */
function Badge({ t, bg, size = 9 }: { t: string; bg: string; size?: number }) {
  return (
    <svg className="tile-icon" viewBox="0 0 20 20" aria-hidden>
      <circle cx="10" cy="10" r="10" fill={bg} />
      <text x="10" y="10" dy="0.35em" textAnchor="middle" fontSize={size} fontWeight="800" fill="#fff">
        {t}
      </text>
    </svg>
  );
}
function KrFlag() {
  return (
    <svg className="tile-icon" viewBox="0 0 20 20" aria-hidden>
      <circle cx="10" cy="10" r="9.5" fill="#fff" stroke="#d1d6db" />
      <path d="M4 10a6 6 0 0 1 12 0z" fill="#cd2e3a" />
      <path d="M4 10a6 6 0 0 0 12 0z" fill="#0047a0" />
    </svg>
  );
}
function UsFlag() {
  return (
    <svg className="tile-icon" viewBox="0 0 20 20" aria-hidden>
      <clipPath id="usf">
        <circle cx="10" cy="10" r="10" />
      </clipPath>
      <g clipPath="url(#usf)">
        <rect width="20" height="20" fill="#fff" />
        {[0, 4, 8, 12, 16].map((y) => (
          <rect key={y} y={y} width="20" height="2" fill="#b22234" />
        ))}
        <rect width="10" height="10" fill="#3c3b6e" />
      </g>
    </svg>
  );
}
function Drop() {
  return (
    <svg className="tile-icon" viewBox="0 0 20 20" aria-hidden>
      <circle cx="10" cy="10" r="10" fill="#2b2f36" />
      <path d="M10 4.2c2.2 3 3.6 5 3.6 6.8a3.6 3.6 0 0 1-7.2 0c0-1.8 1.4-3.8 3.6-6.8z" fill="#f5a524" />
    </svg>
  );
}
const ICONS: Record<string, () => React.ReactElement> = {
  SMSN: () => <Badge t="S" bg="#1428a0" size={11} />,
  SKHX: () => <Badge t="SK" bg="#ea002c" />,
  EWY: KrFlag,
  KR200: KrFlag,
  NIGHT: KrFlag,
  XYZ100: UsFlag,
  SP500: UsFlag,
  SPY: UsFlag,
  QQQ: UsFlag,
  SOXX: () => <Badge t="SOX" bg="#4e5968" size={6.5} />,
  KRW: () => <Badge t="₩" bg="#0e3b36" size={11} />,
  USO: Drop,
  WTI: Drop,
  BRENT: Drop,
  GOLD: () => <Badge t="Au" bg="#c9971c" />,
  DXY: () => <Badge t="$" bg="#2e7d32" size={11} />,
  BTC: () => <Badge t="₿" bg="#f7931a" size={11} />,
  "P-CL": Drop,
  "P-BRENT": Drop,
  "P-GOLD": () => <Badge t="Au" bg="#c9971c" />,
  "P-SILVER": () => <Badge t="Ag" bg="#8a8f98" />,
  "P-NVDA": () => <Badge t="NV" bg="#76b900" />,
  "P-TSLA": () => <Badge t="T" bg="#cc0000" size={11} />,
  "P-MU": () => <Badge t="MU" bg="#0071c5" />,
  "P-TSM": () => <Badge t="TSM" bg="#c8102e" size={6.5} />,
  "P-VIX": () => <Badge t="VIX" bg="#4e5968" size={6.5} />,
  "P-DXY": () => <Badge t="$" bg="#2e7d32" size={11} />,
  HYUNDAI: () => <Badge t="H" bg="#002c5f" size={11} />,
  "P-SPCX": () => <Badge t="X" bg="#111" size={11} />,
  "P-AAPL": () => <Badge t="A" bg="#555" size={11} />,
  "P-MSFT": () => <Badge t="MS" bg="#00a4ef" />,
  "P-GOOGL": () => <Badge t="G" bg="#4285f4" size={11} />,
  "P-AMZN": () => <Badge t="a" bg="#ff9900" size={11} />,
  "P-META": () => <Badge t="M" bg="#0866ff" size={11} />,
  "P-AVGO": () => <Badge t="AV" bg="#cc092f" />,
  "P-COPPER": () => <Badge t="Cu" bg="#b87333" />,
  "P-NATGAS": () => <Badge t="NG" bg="#1f6feb" />,
  "P-JPY": () => <Badge t="¥" bg="#bc002d" size={11} />,
  US10Y: UsFlag,
};

/** 트레이딩뷰 심볼 로고(파일 이름). 못 불러오면 위의 직접 그린 아이콘을 쓴다 */
const LOGO = "https://s3-symbol-logo.tradingview.com/";
const LOGOS: Record<string, string> = {
  SOXX: "ishares",
  KR200: "country/KR",
  NIGHT: "country/KR",
  XYZ100: "indices/nasdaq-100",
  SP500: "indices/s-and-p-500",
  SPY: "spdr-sandp500-etf-tr",
  QQQ: "invesco",
  KRW: "country/KR",
  USO: "crude-oil",
  WTI: "crude-oil",
  BRENT: "crude-oil",
  GOLD: "metal/gold",
  DXY: "indices/u-s-dollar-index",
  BTC: "crypto/XTVCBTC",
  "P-CL": "crude-oil",
  "P-BRENT": "crude-oil",
  "P-GOLD": "metal/gold",
  "P-SILVER": "metal/silver",
  "P-NVDA": "nvidia",
  "P-TSLA": "tesla",
  "P-MU": "micron-technology",
  "P-TSM": "taiwan-semiconductor",
  "P-DXY": "indices/u-s-dollar-index",
  HYUNDAI: "hyundai",
  "P-AAPL": "apple",
  "P-MSFT": "microsoft",
  "P-GOOGL": "alphabet",
  "P-AMZN": "amazon",
  "P-META": "meta-platforms",
  "P-AVGO": "broadcom",
  "P-COPPER": "metal/copper",
  "P-NATGAS": "natural-gas",
  "P-JPY": "country/JP",
  US10Y: "country/US",
};

/**
 * 원에 그대로 넣으면 맞지 않는 공식 로고(가로로 긴 그림)는 원 안의 자리·크기를 정해 넣는다(2026-12-08 SK: "공식 로고를 그대로").
 * 위키미디어 공용 파일. x·y·w는 20×20 원 안 좌표, ratio = 그림 세로 ÷ 가로
 */
const FITTED: Record<string, { src: string; bg: string; x: number; y: number; w: number; ratio: number }> = {
  SMSN: { src: "https://commons.wikimedia.org/wiki/Special:FilePath/Samsung_Logo.svg?width=200", bg: "#1428a0", x: -1, y: 6.3, w: 22, ratio: 84 / 250 },
  SKHX: { src: "https://commons.wikimedia.org/wiki/Special:FilePath/SK_logo.svg?width=200", bg: "#fff", x: 3, y: 4.5, w: 14, ratio: 196 / 250 },
};
function Fitted({ id, onBad }: { id: string; onBad: () => void }) {
  const f = FITTED[id];
  return (
    <svg className="tile-icon tile-logo" viewBox="0 0 20 20" aria-hidden>
      <clipPath id={`fit-${id}`}>
        <circle cx="10" cy="10" r="10" />
      </clipPath>
      <circle cx="10" cy="10" r="10" fill={f.bg} />
      <g clipPath={`url(#fit-${id})`}>
        <image href={f.src} x={f.x} y={f.y} width={f.w} height={f.w * f.ratio} onError={onBad} />
      </g>
    </svg>
  );
}
function Icon({ id }: { id: string }) {
  const [bad, setBad] = useState(false);
  if (FITTED[id] && !bad)
    return (
      <>
        <Fitted id={id} onBad={() => setBad(true)} />
        <span className="cap-icon">{ICONS[id]?.()}</span>
      </>
    );
  const slug = LOGOS[id];
  if (!slug || bad) return ICONS[id]?.() ?? null;
  // 서버에서 그린 이미지는 화면이 살아나기 전에 실패할 수 있어, 붙을 때 한 번 더 본다
  const check = (img: HTMLImageElement | null) => {
    if (img?.complete && img.naturalWidth === 0) setBad(true);
  };
  // 캡처 이미지에는 다른 사이트 그림이 들어가지 않아 직접 그린 아이콘으로 바꿔 넣는다
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img ref={check} className="tile-icon tile-logo" src={slug.startsWith("https://") ? slug : `${LOGO}${slug}.svg`} alt="" onError={() => setBad(true)} />
      <span className="cap-icon">{ICONS[id]?.()}</span>
    </>
  );
}

const fmt = (v: number, d = 2) => v.toLocaleString("ko-KR", { minimumFractionDigits: d, maximumFractionDigits: d });
/** 15:45 대비 원화 등락(같은 % 등락을 지금 원화 값에 되돌려 센다) */
const won = (v: number) => `${v > 0 ? "▲" : v < 0 ? "▼" : ""}${Math.abs(Math.round(v)).toLocaleString()}원`;
const tone = (v: number) => (v > 0 ? "up" : v < 0 ? "down" : "");

function HlBody({ t, d }: { t: Extract<Tile, { kind: "hl" }>; d: NightData | null }) {
  // 미국 지수·원자재·종목·코인은 국내 앱과 같은 기준(전일 미국 마감·정산, 09:00) 자료(extra)로,
  // 국내 종목(삼성전자·SK하이닉스)·KR200은 15:45 대비, 원/달러는 전일 서울 15:30 종가 대비(inputs)로 본다
  const x = d?.extra?.[t.coin];
  // 주말(금요일 CME 마감 뒤)에는 원자재 카드를 금요일 마감 대비로 본다
  const wk = x?.wk;
  // 미국 주말에는 국내 앱처럼 금요일 하루 등락(금요일 마감 ÷ 목요일 마감)을 크게, 주말 거래는 아래 한 줄로
  const fri = x?.fri;
  const ref = wk ? wk.close : fri ? fri.prev : x?.prev;
  const i =
    (x && { coin: t.coin, price: fri ? fri.close : x.price, chg: ref ? ((fri ? fri.close : x.price) / ref - 1) * 100 : null, krw: undefined, spark: x.spark, sparkT: x.sparkT }) ??
    d?.inputs.find((v) => v.coin === t.coin);
  // 원화 환산 종목은 등락률이 KRX 종가 대비라, 선 차트 점선도 그 종가를 달러 가격으로 되돌린 값에 둔다
  const krxBase = !x && i && "krxClose" in i && i.krxClose && i.krw ? (i.price * i.krxClose) / i.krw : undefined;
  const basis = wk ? "주말 거래 · 금요일 마감 대비 · 추정치" : fri ? "금요일 미국 마감 · 전 거래일 대비" : x?.prev && REF_RULES[t.coin] && x.prevAt ? REF_RULES[t.coin].label : x ? "24시간 전 대비" : i && "krxClose" in i && i.krxClose ? "KRX 정규장 종가 대비" : i && "fxClose" in i && i.fxClose ? "전일 서울 종가(15:30) 대비" : t.coin === "KRW" ? "24시간 전 대비" : "15:45 대비";
  // 자료를 받기 전: 서버(Worker)가 최근 값·기준·시각을 미리 넣는 자리(lib/snapshot.ts tileSnap). 받아 오면 덮어쓴다
  if (!i && !d)
    return (
      <p className="tile-sub" data-snap="tile" data-coin={t.coin} data-name={t.label} data-unit={t.unit ?? ""} suppressHydrationWarning>
        불러오는 중…
      </p>
    );
  if (!i) return <p className="tile-price muted">자료 없음</p>;
  return (
    <>
      {/* 가격·등락 오른쪽 남는 자리를 선 차트가 채운다(좁은 카드에서는 아래로) */}
      <div className="tile-body">
        <p className="tile-price">
          {t.unit && <span className="tile-unit">{t.unit}</span>}
          {i.krw ? i.krw.toLocaleString() : fmt(i.price)}
          {t.unit && <span className="tile-word">{t.unit === "₩" ? "원" : "달러"}</span>}
        </p>
        <p className={`tile-chg ${i.chg != null ? tone(i.chg) : ""}`}>
          {i.chg != null ? `${i.chg > 0 ? "+" : ""}${fmt(i.chg)}%` : "-"}
          {i.krw && i.chg != null && <span className="tile-won">{won(i.krw - i.krw / (1 + i.chg / 100))}</span>}
        </p>
        {i.spark && <Spark v={i.spark} t={i.sparkT} base={x ? (ref ?? undefined) : krxBase} />}
      </div>
      {fri && x && (
        <p className="tile-wk">
          주말 거래 {fmt(x.price)} <span className={tone(x.price - fri.close)}>{`${x.price >= fri.close ? "+" : ""}${fmt((x.price / fri.close - 1) * 100)}%`}</span>
        </p>
      )}
      <p className="tile-sub">{wk ? basis : `${t.sub} · ${basis}`}</p>
    </>
  );
}

/** 무기한선물 한 종목의 지금 가격과 등락률(카드와 같은 기준: extra는 REF_RULES·주말 기준, 그 밖은 15:45 대비) */
function quoteOf(coin: string, d: NightData | null) {
  const x = d?.extra?.[coin];
  if (x) {
    const price = x.fri ? x.fri.close : x.price;
    const ref = x.wk ? x.wk.close : x.fri ? x.fri.prev : x.prev;
    return { price, chg: ref ? (price / ref - 1) * 100 : null };
  }
  const i = d?.inputs.find((v) => v.coin === coin);
  return i ? { price: i.price, chg: i.chg } : null;
}

const STRIP: { coin: string; label: string; pre: string; post?: string; href?: string; digits?: number }[] = [
  // 원/달러는 소수점 첫째 자리까지(2026-12-07 SK)
  { coin: "KRW", label: "원/달러", pre: "", post: "원", digits: 1 },
  { coin: "CL", label: "유가(WTI)", pre: "$", href: "/weekend-oil" },
];

/** 원/달러·유가 한 줄(그래프 없이). 2026-12-07 SK: 공탐 계기판이 있던 자리 */
export function QuoteStrip({ d }: { d: NightData | null }) {
  return (
    <div className="quote-strip" data-cap="strip" data-cap-label="원/달러·유가">
      {STRIP.map((s) => {
        const q = quoteOf(s.coin, d);
        const body = (
          <>
            <span className="qs-name">{s.label}</span>
            {q ? (
              <b className="qs-price">{`${s.pre}${fmt(q.price, s.digits)}${s.post ?? ""}`}</b>
            ) : (
              <b className="qs-price" data-snap="quote" data-coin={s.coin} data-pre={s.pre} data-post={s.post ?? ""} data-digits={s.digits ?? 2} suppressHydrationWarning>
                …
              </b>
            )}
            {q?.chg != null && <span className={`qs-chg ${tone(q.chg)}`}>{`${q.chg > 0 ? "+" : ""}${fmt(q.chg)}%`}</span>}
          </>
        );
        return s.href ? (
          <a key={s.coin} className="qs-item" href={s.href}>
            {body}
          </a>
        ) : (
          <span key={s.coin} className="qs-item">
            {body}
          </span>
        );
      })}
    </div>
  );
}

/** 코스피 야간선물 추정 카드: 지금 추정값·등락률과 야간 구간 선 차트(점선 = 등락 기준값) */
function NightBody({ d }: { d: NightData | null }) {
  // data-snap: 서버(Worker)가 최근 추정값을 미리 넣는 자리(lib/snapshot.ts). 받아 오면 덮어쓴다
  if (!d)
    return (
      <p className="tile-sub" data-snap="night" suppressHydrationWarning>
        불러오는 중…
      </p>
    );
  const state = boardState(d.window, d.updated);
  const pts = d.points;
  const span = pts.length ? sparkEnd(d.window, pts[pts.length - 1][0]) - d.window.start : 0;
  const basis = d.baseKind === "close" ? (state === "weekend" ? "금요일 종가 대비" : state === "day" ? "전일 종가 대비" : "주간 종가 대비") : "15:45 대비";
  const kind = state === "weekend" ? "월요일 시작 추정" : state === "day" ? "장중 추정" : "실시간 추정";
  return (
    <>
      <div className="tile-body">
        <p className="tile-price">{fmt(d.est)}</p>
        <p className={`tile-chg ${tone(d.chgPct)}`}>
          {`${d.chgPct > 0 ? "+" : ""}${fmt(d.chgPct)}%`}
          <span className="tile-won">{`${d.chg > 0 ? "▲" : d.chg < 0 ? "▼" : ""}${fmt(Math.abs(d.chg))}`}</span>
        </p>
        {pts.length > 1 && span > 0 && (
          <Spark v={pts.map((p) => p[1])} t={pts.map((p) => Math.min(1, Math.max(0, (p[0] - d.window.start) / span)))} base={d.base} />
        )}
      </div>
      <p className="tile-sub">{`${kind} · ${basis}`}</p>
    </>
  );
}

/** 위젯은 폭이 좁으면 등락을 숨긴다. 이 폭보다 좁은 카드에서는 이 폭으로 그린 뒤 줄여서 보인다 */
const TV_MIN_W = 340;
const TV_H = 150;

function TvBody({ t }: { t: Extract<Tile, { kind: "tv" }> }) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    setW(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  const k = w > 0 && w < TV_MIN_W ? w / TV_MIN_W : 1;
  return (
    <div ref={box} className="tv-fit" style={{ height: k < 1 ? (TV_H + 22) * k : undefined }}>
      <div style={k < 1 ? { width: TV_MIN_W, transform: `scale(${k})`, transformOrigin: "0 0" } : undefined}>
        <TvWidget
          kind="mini-symbol-overview"
          height={TV_H}
          config={{ symbol: t.symbol, width: "100%", height: TV_H, locale: "kr", dateRange: "1D", colorTheme: "light", isTransparent: true, noTimeScale: true }}
        />
      </div>
    </div>
  );
}

/**
 * 작은 선 차트. 가로축은 야간 구간 전체(15:45~다음 거래일 09:00)라 아직 오지 않은 시간은 비어 있고 끝에 지금 점을 찍는다.
 * 구간이 끝난 장중(09:00~15:45)에는 카드 가격과 맞도록 지금 가격까지 이어 오른쪽 끝을 채운다.
 * 점선은 등락률 기준(보통 15:45 가격, 미국·원자재·코인 카드는 REF_RULES 기준 가격). t가 없는 예전 자료는 폭을 다 채운다.
 */
function Spark({ v, t, base = v[0] }: { v: number[]; t?: number[]; base?: number }) {
  const W = 64;
  const H = 36;
  const lo = Math.min(...v, base);
  const hi = Math.max(...v, base);
  const span = hi - lo || 1;
  const y = (x: number) => 2 + (1 - (x - lo) / span) * (H - 4);
  const x = (k: number) => (t && t.length === v.length ? t[k] : k / (v.length - 1)) * W;
  const pts = v.map((p, k) => `${x(k).toFixed(1)},${y(p).toFixed(1)}`).join(" ");
  const k = v.length - 1;
  const id = `sp${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const yb = y(base);
  return (
    // 상자 크기는 카드 배치가 정하고 그림은 그 상자를 채운다(그림 비율이 카드 높이를 늘리지 않게)
    // 선은 기준선 위는 빨강, 아래는 파랑으로 나눠 그린다
    <div className="tile-spark-box">
      <svg className={`tile-spark ${tone(v[k] - base)}`} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden>
        <defs>
          <clipPath id={`${id}u`}>
            <rect x={-2} y={-10} width={W + 4} height={yb + 10} />
          </clipPath>
          <clipPath id={`${id}d`}>
            <rect x={-2} y={yb} width={W + 4} height={H - yb + 10} />
          </clipPath>
        </defs>
        <line x1={0} x2={W} y1={yb} y2={yb} className="base" />
        <polyline points={pts} className="up" clipPath={`url(#${id}u)`} />
        <polyline points={pts} className="down" clipPath={`url(#${id}d)`} />
      </svg>
      {/* 끝 점은 그림을 늘려도 둥글게 보이도록 SVG 밖에 둔다 */}
      {x(k) < W - 0.5 && <span className={`tile-spark-dot ${tone(v[k] - base)}`} style={{ left: `${(x(k) / W) * 100}%`, top: `calc(4px + (100% - 8px) * ${(y(v[k]) / H).toFixed(3)})` }} />}
    </div>
  );
}

const LONG_PRESS = 350;

/** 한 번 탭하면 그 종목의 밤사이 가격 페이지로 가는 카드 */
const PAGE: Record<string, string> = {
  ...Object.fromEntries(NIGHT_STOCKS.map((s) => [s.coin, `/night/${s.slug}`])),
  // 유가 카드는 주말 유가 페이지로
  "P-CL": "/weekend-oil",
  NIGHT: "/night",
  XYZ100: "/live/nasdaq-100",
  SP500: "/live/sp-500",
  BTC: "/live/bitcoin",
  "P-GOLD": "/live/gold",
  "P-SILVER": "/live/silver",
  "P-NVDA": "/live/nvidia",
  "P-TSLA": "/live/tesla",
  "P-MU": "/live/micron",
  "P-TSM": "/live/tsmc",
  EWY: "/live/ewy",
  "P-BRENT": "/weekend-oil",
};

/**
 * 카드 끌어 옮기기. 마우스는 누른 채 조금 움직이면, 손가락은 길게 누르면(아이폰 홈 화면처럼) 집어 든다.
 * 끄는 동안 순서를 바로 바꿔 보여 주고, 놓으면 저장한다.
 */
function useDrag(ids: string[], grid: React.RefObject<HTMLDivElement | null>, onSave: (next: string[]) => void = save) {
  const [order, setOrder] = useState<string[] | null>(null);
  const [held, setHeld] = useState<string | null>(null);
  const st = useRef<{
    id: string;
    pid: number;
    sx: number;
    sy: number;
    gx: number;
    gy: number;
    el: HTMLElement;
    timer?: ReturnType<typeof setTimeout>;
    on: boolean;
    off?: () => void;
  } | null>(null);
  /** 방금 누른 카드를 집어 들었는가(끌기 뒤의 클릭은 탭으로 치지 않는다) */
  const dragged = useRef(false);
  const list = order ?? ids;
  const listRef = useRef(list);
  useLayoutEffect(() => {
    listRef.current = list;
  });

  const place = (x: number, y: number) => {
    const s = st.current;
    const g = grid.current;
    if (!s || !g) return;
    const r = g.getBoundingClientRect();
    s.el.style.transform = `translate(${x - r.left - s.gx - s.el.offsetLeft}px, ${y - r.top - s.gy - s.el.offsetTop}px)`;
  };
  const last = useRef({ x: 0, y: 0 });

  useLayoutEffect(() => {
    if (st.current?.on) place(last.current.x, last.current.y);
  });

  useEffect(() => {
    // 집어 든 뒤에는 화면이 스크롤되지 않게
    const stop = (e: TouchEvent) => st.current?.on && e.preventDefault();
    document.addEventListener("touchmove", stop, { passive: false });
    return () => document.removeEventListener("touchmove", stop);
  }, []);

  const lift = () => {
    const s = st.current;
    if (!s) return;
    s.on = true;
    dragged.current = true;
    try {
      s.el.setPointerCapture(s.pid);
    } catch {}
    navigator.vibrate?.(10);
    setHeld(s.id);
    setOrder(listRef.current);
    place(last.current.x, last.current.y);
  };
  const end = (keep: boolean) => {
    const s = st.current;
    if (!s) return;
    clearTimeout(s.timer);
    s.off?.();
    s.el.style.transform = "";
    if (s.on && keep) onSave(listRef.current);
    st.current = null;
    setHeld(null);
    setOrder(null);
  };

  const props = (id: string) => ({
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      if (e.button !== 0 || (e.target as HTMLElement).closest("button, a:not(.tile-link)")) return;
      dragged.current = false;
      const el = e.currentTarget;
      const r = el.getBoundingClientRect();
      last.current = { x: e.clientX, y: e.clientY };
      st.current = { id, pid: e.pointerId, sx: e.clientX, sy: e.clientY, gx: e.clientX - r.left, gy: e.clientY - r.top, el, on: false };
      if (e.pointerType !== "mouse") st.current.timer = setTimeout(lift, LONG_PRESS);
      // 집어 든 카드는 포인터를 받지 않으므로(아래 카드 찾기) 창에서 듣는다
      const up = () => end(true);
      const cancel = () => end(false);
      window.addEventListener("pointermove", move, { passive: false });
      window.addEventListener("pointerup", up);
      window.addEventListener("pointercancel", cancel);
      st.current.off = () => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
        window.removeEventListener("pointercancel", cancel);
      };
    },
    onContextMenu: (e: React.MouseEvent) => st.current?.on && e.preventDefault(),
  });

  function move(e: PointerEvent) {
    const s = st.current;
    if (!s || s.pid !== e.pointerId) return;
    last.current = { x: e.clientX, y: e.clientY };
    const far = Math.hypot(e.clientX - s.sx, e.clientY - s.sy) > 6;
    if (!s.on) {
      if (!far) return;
      if (e.pointerType === "mouse") lift();
      else return end(false); // 길게 누르기 전에 움직이면 스크롤
    }
    e.preventDefault();
    place(e.clientX, e.clientY);
    const under = document
      .elementsFromPoint(e.clientX, e.clientY)
      .map((n) => (n as HTMLElement).closest?.("[data-tile]") as HTMLElement | null)
      .find((n) => n && n !== s.el);
    const to = under?.dataset.tile;
    if (to) {
      const cur = listRef.current;
      const a = cur.indexOf(s.id);
      const b = cur.indexOf(to);
      if (a >= 0 && b >= 0 && a !== b) {
        const next = [...cur];
        next.splice(a, 1);
        next.splice(b, 0, s.id);
        setOrder(next);
      }
    }
  }

  return { list, held, props, dragged };
}

/** 검색용으로 낮춘 글자(띄어쓰기·기호 무시) */
const norm = (v: string) => v.toLowerCase().replace(/[\s·()/.&-]/g, "");

/**
 * 카드 넣기 목록. 카드가 많아져 한 줄로 길게 늘어놓지 않고 위에 검색 칸과 분류 버튼을 두고,
 * 목록은 분류 제목 아래로 묶는다. 시트 높이는 고정이라 분류를 바꿔도 출렁이지 않는다.
 */
function Picker({ rest, onPick }: { rest: Tile[]; onPick: (id: string) => void }) {
  const [q, setQ] = useState("");
  const [g, setG] = useState<Group | null>(null);
  const k = norm(q);
  const shown = rest.filter(
    (t) => (!g || t.group === g) && (!k || norm(`${t.label} ${t.id} ${t.kind === "hl" ? t.coin : t.kind === "tv" ? t.symbol : ""} ${t.alias ?? ""}`).includes(k)),
  );
  const groups = GROUPS.filter((x) => rest.some((t) => t.group === x));
  return (
    <>
      <input
        type="search"
        className="picker-search"
        placeholder="이름으로 찾기 (예: 스페이스X, 구리, 금리)"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        aria-label="카드 찾기"
      />
      <div className="picker-tabs" role="tablist" aria-label="분류">
        <button type="button" role="tab" aria-selected={!g} onClick={() => setG(null)}>
          전체 <span>{rest.length}</span>
        </button>
        {groups.map((x) => (
          <button key={x} type="button" role="tab" aria-selected={g === x} onClick={() => setG(g === x ? null : x)}>
            {x} <span>{rest.filter((t) => t.group === x).length}</span>
          </button>
        ))}
      </div>
      <div className="picker-list">
        {shown.length === 0 && <p className="muted picker-empty">찾는 카드가 없어요.</p>}
        {GROUPS.map((x) => {
          const list = shown.filter((t) => t.group === x);
          if (!list.length) return null;
          return (
            <section key={x}>
              <h4>{x}</h4>
              <ul>
                {list.map((t) => (
                  <li key={t.id}>
                    <button type="button" onClick={() => onPick(t.id)}>
                      <Icon id={t.id} />
                      <span>{t.label}</span>
                      <span className="muted">{t.kind === "tv" ? "거래 시간에만 움직임" : t.sub}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </>
  );
}

/** 카드 링크의 스크린 리더용 설명. 경로 종류별로 정확한 화면 이름을 붙인다 */
export function tileLinkLabel(label: string, href: string) {
  if (href === "/night") return "코스피200 야간선물 상세 보기";
  if (href.startsWith("/night/")) return `${label} 밤사이 가격 보기`;
  if (href === "/weekend-oil") return `${label} 주말 유가 보기`;
  if (href.startsWith("/live/")) return `${label} 24시간 시세 보기`;
  return `${label} 상세 보기`;
}

/** 화면에서 숨긴 카드(excludeCoins)는 사용자의 localStorage 배치에서 지우지 않고 원래 자리에 유지한다 */
function mergeExcludedOrder(fullIds: string[], nextVisible: string[], isExcluded: (id: string) => boolean) {
  const hidden = fullIds
    .map((id, index) => ({ id, index }))
    .filter(({ id }) => isExcluded(id));
  if (!hidden.length) return nextVisible;
  const merged = [...nextVisible];
  for (const { id, index } of hidden) {
    merged.splice(Math.min(index, merged.length), 0, id);
  }
  return merged;
}

export function Dashboard({
  d,
  excludeCoins,
  title = "해외에서 거래 중인 시세",
  showGuide = true,
}: {
  d: NightData | null;
  excludeCoins?: string[];
  title?: string;
  showGuide?: boolean;
}) {
  const ids = useIds();
  const [edit, setEdit] = useState(false);
  const [picking, setPicking] = useState(false);
  const grid = useRef<HTMLDivElement>(null);
  const excludeKey = excludeCoins?.join(",") ?? "";
  const isExcluded = useCallback(
    (id: string) => {
      if (!excludeKey) return false;
      const set = new Set(excludeKey.split(","));
      const t = BY_ID.get(id);
      return !t || set.has(id) || (t.kind === "hl" && set.has(t.coin));
    },
    [excludeKey],
  );
  const visibleIds = useMemo(() => ids.filter((id) => !isExcluded(id)), [ids, isExcluded]);
  const saveVisible = useCallback(
    (nextVisible: string[]) => save(mergeExcludedOrder(ids, nextVisible, isExcluded)),
    [ids, isExcluded],
  );
  const { list, held, props, dragged } = useDrag(visibleIds, grid, saveVisible);
  const router = useRouter();
  const rest = TILES.filter((t) => !ids.includes(t.id) && !isExcluded(t.id));
  // 캡처 이미지에는 앞쪽 무기한선물 카드 6개만 넣는다

  return (
    <section className="dash" aria-label="시세 카드" data-cap-group>
      <div className="dash-head">
        <h2>{title}</h2>
        <button type="button" className="dash-edit no-capture" aria-pressed={edit} onClick={() => setEdit(!edit)}>
          {edit ? "완료" : "카드 편집"}
        </button>
      </div>
      <div className={`dash-grid${edit ? " editing" : ""}`} ref={grid}>
        {list.map((id) => {
          const t = BY_ID.get(id)!;
          const href = !edit ? PAGE[id] : undefined;
          const go = href ? () => router.push(href) : undefined;
          return (
            <article
              key={id}
              data-tile={id}
              // 캡처 공유에서 고를 수 있는 카드(위젯 카드는 찍히지 않아 뺀다)
              {...(t.kind !== "tv" && { "data-cap": id, "data-cap-label": t.label })}
              className={`tile${held === id ? " held" : ""}${t.kind === "tv" ? " no-capture" : ""}${href ? " linked" : ""}`}
              {...props(id)}
              {...(go && {
                onClick: () => !dragged.current && go(),
              })}
            >
              <h3 className="tile-label">
                {href ? (
                  <Link
                    href={href}
                    className="tile-link"
                    aria-label={tileLinkLabel(t.label, href)}
                    draggable={false}
                    onClick={(e) => {
                      if (dragged.current) e.preventDefault();
                      e.stopPropagation();
                    }}
                  >
                    <Icon id={id} />
                    <span>{t.label}</span>
                  </Link>
                ) : (
                  <>
                    <Icon id={id} />
                    {t.label}
                  </>
                )}
              </h3>
              {t.kind === "hl" ? (
                <HlBody t={t} d={d} />
              ) : t.kind === "night" ? (
                <NightBody d={d} />
              ) : (
                <TvBody t={t} />
              )}
              {/* 편집 중에는 위젯 위를 덮어 카드 어디를 잡아도 끌 수 있게 */}
              {edit && t.kind === "tv" && <div className="tile-cover" />}
              {edit && (
                <button type="button" className="tile-remove no-capture" onClick={() => save(ids.filter((x) => x !== id))} aria-label={`${t.label} 빼기`}>
                  ×
                </button>
              )}
            </article>
          );
        })}
        {edit && rest.length > 0 && (
          <button type="button" className="tile tile-new no-capture" onClick={() => setPicking(true)} aria-label="카드 넣기">
            +
          </button>
        )}
      </div>
      {picking && (
        <div className="picker-bg" onClick={() => setPicking(false)}>
          <div className="picker" role="dialog" aria-label="카드 넣기" onClick={(e) => e.stopPropagation()}>
            <div className="picker-head">
              <h3>카드 넣기</h3>
              <button type="button" onClick={() => setPicking(false)} aria-label="닫기">
                ×
              </button>
            </div>
            <Picker
              rest={rest}
              onPick={(id) => {
                save([...ids, id]);
                setPicking(false);
              }}
            />
          </div>
        </div>
      )}
      {edit && (
        <div className="dash-add no-capture">
          <p className="muted">카드를 끌어 순서를 바꾸고, ×로 빼고, +로 넣을 수 있어요.</p>
          <button type="button" className="dash-reset" onClick={() => save(null)}>
            기본 배치로 되돌리기
          </button>
        </div>
      )}
      {showGuide && (
        <Fold small title="카드 안내" className="no-capture">
          <p>
            카드를 길게 누르거나(마우스는 끌어서) 원하는 자리로 옮길 수 있어요. 무기한선물 카드는 Hyperliquid(trade.xyz·기본 거래소) 시세이고, 등락률은 카드 아래에 적힌
            기준으로 셉니다. 미국 지수·종목은 전일 미국 마감(뉴욕 16:00), 원유·금·은은 전일 CME 정산, 비트코인은 오늘 09:00, 삼성전자·SK하이닉스·현대차는 그날 KRX 종가,
            KR200은 오늘 15:45 대비, 원/달러는 국내 앱처럼 전 거래일 서울 외환시장 주간 종가(15:30) 대비예요. 나스닥 100·S&P 500 무기한선물은 지수를 따라가서, 이자 몫이 붙는 CME 선물(12월물 등)보다 0.3~0.5% 낮게 보일 수 있어요. 삼성전자·SK하이닉스·현대차는 1주 기준 달러 가격에 원/달러를 곱한 값을, 그날 KRX 종가가 있으면 15:30 무렵 대비 움직인 비율만큼 종가에서 옮긴 값이에요. 미국 주말(금요일 마감 뒤)에는 미국 지수·종목 카드가 국내 앱처럼 금요일 하루 등락을 보여 주고, 주말에 움직인 무기한선물 가격은
            카드 아래 &lsquo;주말 거래&rsquo;에 따로 적어요. ETF·금리 등 그 밖의 카드는 트레이딩뷰 위젯으로 보여 줍니다. 카드 배치는 이 브라우저에만 저장됩니다.
          </p>
        </Fold>
      )}
    </section>
  );
}
