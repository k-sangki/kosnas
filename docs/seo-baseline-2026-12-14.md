# SEO·HTML 베이스라인 진단 기록 (2026-12-14)

`main` 기준(커밋 `73faf3e`, Next.js 16.4.2 정적 빌드 산출물 `.next/server/app/`)에 대해 `npm run seo:audit`로 측정한 현재 상태다. 후속 SEO 개선 PR들의 전·후 비교 기준선으로 사용한다.

## 측정 요약

| 항목 | 베이스라인 수치 | 비고 |
| --- | ---: | --- |
| 사이트맵 URL | 170개 | HTML 누락 0, canonical 불일치 0, noindex 0 |
| 정적 HTML 파일 | 235개 | 사이트맵 170 + 비사이트맵 63 + Next 내부 2(`/_not-found`, `/_global-error`) |
| 치명적 오류 (`ERRORS`) | 0건 | `npm run seo:audit -- --strict` 통과 |
| 개선 대상 경고 (`WARNINGS`) | 9건 | 아래 P0~P1 항목별 상세 참조 |
| `/` vs `/night` 5어절 유사도 | 97.7% / 80.6% | 공통 shingle 722개 (`home=739`, `night=896`) |
| `/` → `/night` 직접 `<a href="/night">` | 0건 | 전체 사이트맵에서 `/night` 유입은 20개 페이지 |
| 고아 페이지(유입 0건) | 1개 | `/test` |
| 비사이트맵 색인 허용 누수 | 1개 | `/brief` (비어 있음, `index, follow`) |
| 이중 타이틀 접미사(`\| 코스나스 \| 코스나스`) | 1개 | `/talk` (비사이트맵, `noindex, follow`) |
| 대상 페이지 초기 HTML `[data-snap]` 대기 | 17/17개 | 16개 실시간 페이지, `…` 요소 총 31개 (홈 9개) |
| 사이트맵 `lastmod` 누락 | 17개 | `/test`, `/privacy`, `/contact`, `/guide/*` 14개 |
| 사이트맵 홈 URL 끝 슬래시 | 없음 | `https://kosnas.com` (`index.html` canonical도 동일) |

## 1. 사이트맵 URL 전수 검증 및 메타데이터

- 사이트맵 170개 URL 모두 정적 HTML이 존재하며 `noindex` 혼입은 0건이다.
- `<title>`, `<meta name="description">`, `<h1>`, self-referencing `<link rel="canonical">` 누락은 모두 0건이며 중복 `<title>`도 없다.
- 홈(`/`)은 사이트맵 `<loc>`과 `<link rel="canonical">` 모두 `https://kosnas.com`(끝 슬래시 없음)으로 일치한다.
- **이중 타이틀 접미사(비사이트맵 1건)**: `/talk`의 `<title>`이 `오늘의 한마디 | 코스나스 | 코스나스`로 출력된다. `src/app/talk/page.tsx`에서 `pageMeta({ title: "오늘의 한마디 | 코스나스" })`를 넘기면서 `layout.tsx`의 `template: "%s | 코스나스"`가 한 번 더 붙은 결과다.

## 2. 비사이트맵 페이지 색인 누수

비사이트맵 정적 HTML 63개(Next.js 내부 `/_not-found`, `/_global-error` 2개 제외)의 분류는 다음과 같다.

| 구분 | 개수 | robots 상태 |
| --- | ---: | --- |
| `/kr/industry/*` (`shown < 3`) | 37 | `noindex, follow` |
| `/econ/earnings/*` (`EARN_INDEXABLE=false`) | 13 | `noindex, follow` |
| `/test/[type]` | 9 | `noindex, follow` |
| `/econ/bok`, `/econ/jolts` (`THIN_ECON`) | 2 | `noindex, follow` |
| `/talk` | 1 | `noindex, follow` (이중 타이틀) |
| **`/brief` (색인 허용 누수)** | **1** | **`index, follow, max-image-preview:large, max-snippet:-1`** |

- `src/data/brief-archive.json`이 비어 있어 `sitemap.ts`는 `/brief`를 제외하지만, `src/app/brief/page.tsx`에 빈 상태 `noindex` 처리가 없어 `아직 모인 요약이 없어요.`만 있는 빈 페이지가 색인 허용 상태로 남아 있다.

## 3. robots.txt 검증

- `User-Agent: *` 및 `Googlebot`에 `Disallow: /` 전체 차단이 없다.
- `Disallow: /api/`, `Disallow: /lab/` 차단이 유지되고 있다.
- `Sitemap: https://kosnas.com/sitemap.xml` 선언이 존재한다.

## 4. 내부 링크 그래프 (사이트맵 170개 초기 HTML 기준)

- **고아 페이지(유입 링크 0건)**: `/test` (1개). 사이트맵에는 포함되어 있으나 사이트맵 170개 페이지 어디에서도 `/test`로 연결하는 `<a href="/test">`가 없다.
- **유입 1건 페이지**: 6개 (`/kr/industry/auto-2`, `/kr/industry/defense-1`, `/kr/industry/food-2`, `/kr/industry/media-1`, `/kr/industry/ship-0`, `/kr/industry/transport-2`).
- **홈(`/`) 발신 링크**: 내부 고유 76개(총 80개 `<a>`), 외부 고유 0개.
- **홈(`/`) → `/night` 직접 링크**: **0건**. 전체 사이트맵에서 `/night`로 연결되는 페이지는 20개(`/night/*`, `/live/*`, `/weekend-oil`, 일부 `/guide/*` 등)지만 최상위 허브인 `/`에서 직접 링크가 없다.

## 5. 본문 5어절 유사도 (`/` vs `/night`)

`<body>`에서 `<script>`, `<style>`, `<header>`, `<footer>`, `<nav>`, `<noscript>`를 제거하고 태그 제거·엔티티 디코딩 후 공백 기준 토큰화해 연속 5어절 shingle 집합을 비교했다.

| 지표 | `/` (홈) | `/night` |
| --- | ---: | ---: |
| 본문 글자 수 | 3,196자 | 3,878자 |
| 공백 기준 토큰 수 | 743개 | 900개 |
| 5어절 shingle 수 | 739개 | 896개 |
| 공통 shingle 수 | 722개 | 722개 |
| **겹침 비율 (`overlapPct`)** | **97.7%** | **80.6%** |

홈과 `/night`가 모두 `NightContent`를 렌더링해 본문 대부분이 중복된다.

## 6. 초기 HTML `[data-snap]` 및 대기 상태(`…`)

실시간 시세 대상 16개 페이지(`/`, `/night`, `/night/*` 2개, `/live/*` 10개, `/weekend-oil`, `/us`)의 정적 HTML을 점검한 결과, `[data-snap]` 요소 **17개 전부가 `불러오는 중…` 대기 상태**이며 초기 HTML 내 `…` 포함 요소는 총 **31개**다.

| 경로 | `[data-snap]` 수 및 속성 | `…` 요소 수 | 세부 분류 |
| --- | --- | ---: | --- |
| `/` | 1 (`data-snap=night`) | 9 | `tile-price:5`, `qs-price:2`, `wall-empty:1`, `data-snap:1` |
| `/night` | 2 (`data-snap=night` ×2) | 8 | `tile-price:5`, `wall-empty:1`, `data-snap:2` |
| `/night/samsung-electronics` | 1 (`data-snap=stock`, `data-coin=SMSN`) | 1 | `data-snap:1` |
| `/night/sk-hynix` | 1 (`data-snap=stock`, `data-coin=SKHX`) | 1 | `data-snap:1` |
| `/live/*` (10개 페이지) | 각 1 (`data-snap=live`, `data-coin=*`) | 각 1 (총 10) | 각 `data-snap:1` |
| `/us` | 1 (`data-snap=us`) | 1 | `data-snap:1` |
| `/weekend-oil` | 1 (`data-snap=oil`) | 1 | `data-snap:1` |

## 7. 사이트맵 `lastmod` 정합성

- **홈 URL**: `https://kosnas.com` (끝 슬래시 없음).
- **`lastmod` 누락 (17개)**:
  - 정적 페이지 3개: `/test`, `/privacy`, `/contact`
  - 가이드 14개: `sector-rotation`, `quadrant`, `move-strength`, `relative-strength`, `leaders`, `breadth`, `night-estimate`, `ewy-kospi`, `industry`, `acceleration`, `money-flow`, `down-days`, `leader-candidates`, `us-sector-map`
- **동일 `lastmod` 일괄 사용 그룹 (`>= 5` URLs)**:
  - `/econ/*` 18개: 모두 `2026-12-12T15:00:00.000Z` (전체 `econ.json` 갱신일 일괄 적용)
  - `/investors/*` 15개: 모두 `2026-12-12T15:00:00.000Z` (전체 `investors-13f.json` 갱신일 일괄 적용, 개별 분기 공시일 미구분)
  - `/kr/industry/*` 41개, `/kr/sector/*` 26개, `/kr/theme/*` 10개, `/kr/screener/*` 5개: 모두 `2026-12-09T15:00:00.000Z` (`kr-sectors.json` `asof=2026-12-10` KST 자정)
  - `/live/*` 10개(및 `/`, `/night`, `/night/*`, `/weekend-oil`, `/us` 포함 16개): 모두 `2026-11-24T15:00:00.000Z` (`PAGE_DATES` 고정값 `2026-11-25`)

## 8. 경계 산업 페이지 분포 (`kr-sectors.json`, `asof=2026-12-10`)

`industryPages("kr")` 전체 **78개** 중 현재 기준(`INDUSTRY_INDEX_MIN = 3`)으로 **색인 41개 / 비색인(`noindex`) 37개**다.

- 표시 종목 수(`shown`)별 산업 개수:
  - `shown = 0`: 11개 (비색인)
  - `shown = 1`: 19개 (비색인)
  - `shown = 2`: 7개 (비색인 — 경계 직전)
  - `shown = 3`: 6개 (색인 — 경계 직후)
  - `shown = 4`: 6개 (색인)
  - `shown = 5`: 3개 (색인)
  - `shown >= 6`: 26개 (색인, 최대 27종목)

경계 구간(`shown` 2~5개) 산업 목록:

| 상태 | `shown` | 산업 (`id` / 이름) |
| --- | ---: | --- |
| 비색인 (`noindex`) | 2 | `defense-0` 항공·우주, `auto-0` 완성차, `machinery-2` 건설·광업 기계, `chem-5` 고무제품, `chem-4` 화학섬유, `transport-1` 해운, `internet-2` 포털·데이터 |
| 색인 (경계 최소) | 3 | `ship-0` 조선, `defense-1` 무기, `construction-3` 건자재, `retail-0` 종합 소매, `transport-2` 항공, `finance-0` 은행 |
| 색인 | 4 | `semis-1` 시스템반도체, `semis-3` 소재·부품, `retail-1` 소매, `internet-1` IT 서비스, `media-1` 음악, `finance-4` 기타 금융 |
| 색인 | 5 | `pharma-2` 의료용품, `steel-0` 철강, `steel-3` 금속 가공품 |

## 9. 재현 및 CI 연동

```bash
npm run build
npm run seo:audit                 # 사람이 읽는 요약 출력
npm run seo:audit -- --strict     # 치명적 회귀 시 exit 1 (CI 적용)
npm run seo:audit -- --json /tmp/seo-audit.json
```

후속 PR에서는 위 경고 9건을 단계적으로 0건에 가깝게 줄여 나간다.
