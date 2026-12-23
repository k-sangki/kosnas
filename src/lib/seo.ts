import type { Metadata } from "next";

/** 검색 결과에 보이는 사이트 이름. 구글은 WebSite 이름·og:site_name·제목이 같은 이름일 때 따른다 */
export const SITE_NAME = "코스나스";
export const OG_IMAGE = { url: "/og.png", width: 1200, height: 630, alt: "KosNas - 코스피 야간선물 실시간 추정, 국내 섹터 순환, 미국 증시 흐름" };

/**
 * 페이지 메타데이터. 하위 페이지의 openGraph 는 상위 것을 통째로 덮으므로
 * 공유 미리보기(제목·주소·이미지)가 빠지지 않게 페이지마다 한 번에 채운다.
 */
export function pageMeta(p: { title: string; description: string; path: string; keywords?: string[] }): Metadata {
  const full = `${p.title} | ${SITE_NAME}`;
  return {
    title: p.title,
    description: p.description,
    ...(p.keywords ? { keywords: p.keywords } : {}),
    alternates: { canonical: p.path },
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      locale: "ko_KR",
      title: full,
      description: p.description,
      url: p.path,
      images: [OG_IMAGE],
    },
    twitter: { card: "summary_large_image", title: full, description: p.description, images: [OG_IMAGE.url] },
  };
}

/**
 * 장 마감 자료 페이지 설명 앞머리 '11월 14일 장 마감 기준 · '. 검색 결과 설명에 자료 날짜가 보이면
 * 지금 자료라는 것이 드러나 눌러 볼 이유가 생긴다(2026-11-17 CTR 개선). 날짜가 없으면 빈 문자열.
 */
export function asofPrefix(asof: string | undefined) {
  const m = asof?.match(/^\d{4}-(\d{2})-(\d{2})/);
  return m ? `${Number(m[1])}월 ${Number(m[2])}일 장 마감 기준 · ` : "";
}

/** 제목 꼬리용 짧은 날짜 '11월 14일'. 없으면 빈 문자열 */
export function asofDay(asof: string | undefined) {
  const m = asof?.match(/^\d{4}-(\d{2})-(\d{2})/);
  return m ? `${Number(m[1])}월 ${Number(m[2])}일` : "";
}

/** 섹터 화면 공통 검색어 */
export const SECTOR_KEYWORDS = ["섹터", "순환매", "국장 순환매", "섹터 순위", "섹터 등락", "섹터 등락률", "업종 순위", "업종 등락률", "섹터 순환"];

type Crumb = [name: string, path: string];

/** 검색 결과에 '홈 › 가이드 › …' 경로로 보이게 하는 BreadcrumbList */
export function breadcrumbLd(site: string, crumbs: Crumb[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [[SITE_NAME, "/"] as Crumb, ...crumbs].map(([name, path], i) => ({
      "@type": "ListItem",
      position: i + 1,
      name,
      item: `${site}${path === "/" ? "" : path}`,
    })),
  };
}

/** 사이트 이름(검색 결과의 'KosNas' 표시)과 운영 주체 */
export function siteLd(site: string, description: string) {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${site}/#website`,
        url: site,
        name: SITE_NAME,
        alternateName: ["KosNas", "kosnas.com"],
        description,
        inLanguage: "ko-KR",
        publisher: { "@id": `${site}/#org` },
      },
      {
        "@type": "Organization",
        "@id": `${site}/#org`,
        name: SITE_NAME,
        url: site,
        logo: { "@type": "ImageObject", url: `${site}/icon-512.png`, width: 512, height: 512 },
        email: "contact@kosnas.com",
      },
    ],
  };
}

/** 가이드 글의 Article 구조화 데이터 — AI 검색이 글 주체·작성일을 알아보게(2026-12-23, 트립날씨에서 인용된 가이드와 같은 형태) */
export function articleLd(site: string, p: { title: string; description: string; path: string; updated?: string }) {
  const org = { "@type": "Organization", "@id": `${site}/#org`, name: SITE_NAME, url: site };
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: p.title,
    description: p.description,
    ...(p.updated ? { dateModified: p.updated } : {}),
    inLanguage: "ko-KR",
    author: org,
    publisher: org,
    mainEntityOfPage: `${site}${p.path}`,
  };
}

/** 산업 이름과 다르게 더 많이 찾는 이름(네이버 키워드 도구 2026-10-28: 2차전지·방산·HBM 관련주 등). 제목에 첫 별칭을 괄호로 붙인다 */
export const INDUSTRY_ALIASES: Record<string, string[]> = {
  메모리: ["HBM", "메모리 반도체", "반도체"],
  시스템반도체: ["비메모리", "AI 반도체"],
  "반도체 장비": ["반도체 소부장"],
  "배터리 셀": ["2차전지", "이차전지"],
  "배터리 소재": ["2차전지 소재", "이차전지 소재"],
  무기: ["방산", "방산주"],
  "변압기·배전반": ["전력기기"],
  "항공·우주": ["우주항공"],
  완성차: ["자동차", "자동차주"],
};

/** 산업 관련주 페이지 이름: "무기(방산)" */
export const industryLabel = (name: string) => (INDUSTRY_ALIASES[name] ? `${name}(${INDUSTRY_ALIASES[name][0]})` : name);

/** 산업 관련주 검색어: 띄어쓴 것·붙여 쓴 것 둘 다 */
export const industryKeywords = (name: string) =>
  [name, ...(INDUSTRY_ALIASES[name] ?? [])].flatMap((n) => [n, `${n} 관련주`, `${n.replace(/\s+/g, "")}관련주`, `${n} 대장주`, `${n.replace(/\s+/g, "")}대장주`, `${n} 주가`]);

/** '2026-10-29' → '2026년 10월 29일' */
export function krDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return `${y}년 ${m}월 ${d}일`;
}

/** 구글 Dataset description은 50~5000자여야 한다(2026-11-04 서치콘솔 경고: 테마 페이지 설명이 짧았다). 짧으면 기준일·출처 문장을 붙인다 */
export function datasetDescription(text: string, asof: string) {
  const tail = ` ${krDate(asof)} 장 마감 기준으로 금융위원회 주식시세정보를 바탕으로 코스나스가 매일 계산한 참고값입니다.`;
  const out = [...text].length < 50 ? text + tail : text;
  return [...out].length > 5000 ? [...out].slice(0, 4999).join("") + "…" : out;
}

/**
 * 장 마감 자료로 만든 표 페이지의 Dataset 구조화 데이터. 기준일(dateModified)·출처·만든 곳을 밝혀
 * AI 답변·검색이 '언제 기준, 누가 계산한 숫자'인지 알고 인용하게 한다(2026-11-02).
 */
export function datasetLd(site: string, p: { name: string; description: string; path: string; asof: string; keywords?: string[]; /** DART 분기 실적으로 만든 표(시세 없음). 설명문은 50자 넘게 직접 쓴다 */ earnings?: boolean }) {
  return {
    "@context": "https://schema.org",
    "@type": "Dataset",
    name: p.name,
    description: p.earnings ? p.description : datasetDescription(p.description, p.asof),
    url: `${site}${p.path}`,
    inLanguage: "ko-KR",
    isAccessibleForFree: true,
    // license는 두지 않는다: 원천(금융위 시세)이 공공누리 4유형이라 재사용 허락을 줄 수 없다(2026-12-07, 11-03 CC BY 4.0 결정 철회)
    dateModified: p.asof,
    temporalCoverage: p.asof,
    ...(p.keywords?.length ? { keywords: p.keywords.slice(0, 12) } : {}),
    creator: { "@type": "Organization", "@id": `${site}/#org`, name: SITE_NAME, url: site },
    publisher: { "@id": `${site}/#org` },
    // 출처는 주소만 적는다. 이름까지 넣은 Dataset으로 두면 구글이 별도 데이터세트로 보고 description·license·creator 누락을 경고한다(2026-11-03)
    isBasedOn: p.earnings ? "https://opendart.fss.or.kr" : "https://www.data.go.kr/data/15094808/openapi.do",
  };
}
