import type { Metadata } from "next";
import { JsonLd } from "@/components/JsonLd";
import { articleLd, breadcrumbLd, pageMeta } from "@/lib/seo";
import { SITE_URL } from "@/app/layout";
import Link from "next/link";
import { SiteLinks } from "@/components/SiteLinks";
import { notFound } from "next/navigation";
import { AdSlot } from "@/components/AdSlot";
import { AD_SLOTS } from "@/lib/ad-slots";
import { SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { GUIDES, findGuide } from "@/lib/guides";

export const dynamicParams = false;

export function generateStaticParams() {
  return GUIDES.map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({ params }: PageProps<"/guide/[slug]">): Promise<Metadata> {
  const g = findGuide((await params).slug);
  return g ? pageMeta({ title: g.title, description: g.description, path: `/guide/${g.slug}` }) : {};
}

export default async function GuidePage({ params }: PageProps<"/guide/[slug]">) {
  const g = findGuide((await params).slug);
  if (!g) notFound();
  const others = GUIDES.filter((x) => x.slug !== g.slug);
  return (
    <div className="shell">
      <SiteHeader active="guide" />
      <main className="stack">
        <JsonLd data={breadcrumbLd(SITE_URL, [["가이드", "/guide"], [g.title, `/guide/${g.slug}`]])} />
        <JsonLd data={articleLd(SITE_URL, { title: g.title, description: g.description, path: `/guide/${g.slug}`, updated: g.updated })} />
        <Link href="/guide" className="back">
          ← 가이드
        </Link>
        <article className="card seo-text doc">
          <h1>{g.title}</h1>
          {g.updated && <p className="muted small-note">{g.updated} 작성 · 코스나스</p>}
          {g.body}
        </article>
        <AdSlot slot={AD_SLOTS.sector} />
        <section className="card">
          <h2 className="card-title">관련 화면</h2>
          <SiteLinks show={relatedLinks(g.slug)} />
        </section>
        <section className="card">
          <h2 className="card-title">다른 가이드</h2>
          <ul className="guide-links">
            {others.map((o) => (
              <li key={o.slug}>
                <Link href={`/guide/${o.slug}`}>{o.title}</Link>
              </li>
            ))}
          </ul>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}

/** 가이드 주제에 맞는 화면 링크 줄(2026-11-25 외부 검색 진단: 투자자·섹터·실시간 화면으로 가는 링크 보강) */
function relatedLinks(slug: string): ("live" | "econ" | "sectors" | "investors")[] {
  if (slug === "13f" || slug === "investor-filings") return ["investors", "econ"];
  if (["night-estimate", "ewy-kospi", "perpetual-futures", "expiry-day", "kosnas-dashboard", "us-market-hours"].includes(slug)) {
    return ["live", "econ"];
  }
  if (["econ-calendar-guide", "schedule-guide"].includes(slug)) return ["econ", "live"];
  if (["usd-krw-kospi", "vix", "us-sector-map", "dollar-index"].includes(slug)) return ["live", "econ", "investors"];
  return ["sectors", "live"];
}
