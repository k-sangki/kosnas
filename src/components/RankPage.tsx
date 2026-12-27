import type { CSSProperties } from "react";
import Link from "next/link";
import { RankList } from "@/components/RankList";
import { SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { RANK_LABEL, type RankKey, type RankRow } from "@/lib/earn-rank";
import { krLogo } from "@/lib/kr-logos";

/** 섹터·테마의 실적 순위 한 부문(50위까지) */
export function RankPage({ name, path, keys, active, period, rows, look, note }: { name: string; /** 본 페이지 주소 */ path: string; keys: RankKey[]; active: RankKey; period: string; rows: RankRow[]; look: { color: string; emoji: string }; note?: string }) {
  return (
    <div className="shell earn-page" style={{ "--sec": look.color } as CSSProperties}>
      <SiteHeader active="kr" />
      <main className="stack">
        <Link href={path} className="back">
          ← {name}
        </Link>
        <section className="card earn-hero">
          <h1 className="page-title">
            <span className="earn-emoji" aria-hidden>
              {look.emoji}
            </span>
            {name} {RANK_LABEL[active]} 순위
          </h1>
          <nav className="rank-tabs" aria-label="순위 부문">
            {keys.map((k) => (
              <Link key={k} href={`${path}/${k}`} aria-current={k === active ? "page" : undefined}>
                {RANK_LABEL[k]}
              </Link>
            ))}
          </nav>
        </section>
        <section className="card">
          <h2 className="card-title">
            {RANK_LABEL[active]} 상위 {rows.length}종목 <span className="muted">{period}{active === "net" ? "" : " · 전년 동기 대비"}</span>
          </h2>
          <RankList key={active} rows={rows.map((x) => ({ ...x, logo: krLogo(x.code) }))} active={active} />
          <p className="muted small-note">
            {active === "op" || active === "rev" ? "▲▼는 전년 같은 분기 대비, " : ""}작은 막대는 최근 다섯 분기 {active === "rev" || active === "growth" ? "매출입니다" : "영업이익(파란색은 적자)입니다"}. {note}
          </p>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
