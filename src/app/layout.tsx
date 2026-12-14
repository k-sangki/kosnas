import type { Metadata, Viewport } from "next";
import Script from "next/script";
import "./globals.css";
import { JsonLd } from "@/components/JsonLd";
import { PullToRefresh } from "@/components/PullToRefresh";
import { UpdateWatcher } from "@/components/UpdateWatcher";
import { OG_IMAGE, SITE_NAME, siteLd } from "@/lib/seo";
import { THEME_SCRIPT } from "@/lib/theme-script";

export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://kosnas.com";
// 시크릿에 줄바꿈이 섞여 들어와도 ads.txt·스크립트 주소가 깨지지 않게 다듬는다
const ADSENSE = process.env.NEXT_PUBLIC_ADSENSE_CLIENT?.trim() || "ca-pub-2807429912252096";

// Google 애널리틱스 4 측정 ID (공개 값)
const GA_ID = "G-Z3JCEMSBJT";

const TITLE = "코스나스 | 국내외 증시·선물·환율 실시간 금융 대시보드";
const DESCRIPTION =
  "코스피200 야간선물 추정, 나스닥100·S&P 500 해외 시세, 원/달러 환율, 국제유가(WTI), 주요 경제지표·일정, 국내외 섹터 순환과 테마 흐름을 한 화면에서 확인하고 전용 페이지로 바로 이동하는 실시간 금융 대시보드입니다.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: TITLE,
    template: `%s | ${SITE_NAME}`,
  },
  description: DESCRIPTION,
  applicationName: SITE_NAME,
  // 아이폰 홈 화면에 추가할 때 기본 이름(없으면 긴 페이지 제목이 들어간다)
  appleWebApp: { title: SITE_NAME },
  keywords: ["코스나스", "KosNas", "실시간 금융 대시보드", "코스피200 야간선물", "코스피 야간선물", "나스닥 선물", "S&P 500 선물", "원/달러 환율", "국제유가 실시간", "WTI 유가", "경제지표", "주요 일정", "국내 섹터 순환", "미국 증시", "테마 관련주", "유명 투자자 포트폴리오"],
  openGraph: { type: "website", siteName: SITE_NAME, locale: "ko_KR", title: TITLE, description: DESCRIPTION, url: "/", images: [OG_IMAGE] },
  twitter: { card: "summary_large_image", images: [OG_IMAGE.url] },
  robots: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 },
  formatDetection: { telephone: false },
  other: {
    "naver-site-verification": "1f7273a6d588ea39e5b60c5c8e84f6741f5b6056",
    ...(ADSENSE ? { "google-adsense-account": ADSENSE } : {}),
  },
};

export const viewport: Viewport = {
  themeColor: "#111216",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <link rel="preconnect" href="https://cdn.jsdelivr.net" crossOrigin="" />
        <link
          rel="stylesheet"
          crossOrigin="anonymous"
          href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"
        />
        {ADSENSE && <script async crossOrigin="anonymous" src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE}`} />}
      </head>
      <body>
        <JsonLd data={siteLd(SITE_URL, DESCRIPTION)} />
        {children}
        <PullToRefresh />
        <UpdateWatcher />
        <Script src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`} strategy="afterInteractive" />
        <Script id="ga4" strategy="afterInteractive">
          {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${GA_ID}');`}
        </Script>
      </body>
    </html>
  );
}
