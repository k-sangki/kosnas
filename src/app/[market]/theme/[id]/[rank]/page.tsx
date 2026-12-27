import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RankPage } from "@/components/RankPage";
import { rankKeys, rankMeta, rankRows } from "@/lib/earn-rank";
import { THEME_GROWTH_MIN, periodText } from "@/lib/earnings";
import { themeLook } from "@/lib/sector-look";
import { THEMES, findTheme, themeData, themePeriod } from "@/lib/themes";

/** 테마 페이지 '실적 상위'의 한 부문을 50위까지 */
export const dynamicParams = false;

export function generateStaticParams() {
  return THEMES.flatMap((t) => rankKeys().map((rank) => ({ market: "kr", id: t.id, rank })));
}

export async function generateMetadata({ params }: PageProps<"/[market]/theme/[id]/[rank]">): Promise<Metadata> {
  const { id, rank } = await params;
  const t = findTheme(id);
  const key = rankKeys().find((k) => k === rank);
  return t && key ? rankMeta(`${t.name} 관련주`, key, `/kr/theme/${id}`, periodText(themePeriod)) : {};
}

export default async function ThemeRankPage({ params }: PageProps<"/[market]/theme/[id]/[rank]">) {
  const { market, id, rank } = await params;
  const t = findTheme(id);
  const key = rankKeys().find((k) => k === rank);
  if (market !== "kr" || !t || !key) notFound();
  return (
    <RankPage
      name={`${t.name} 관련주`}
      path={`/kr/theme/${id}`}
      keys={rankKeys()}
      active={key}
      period={periodText(themePeriod)}
      rows={rankRows(themeData(id), themePeriod, key, THEME_GROWTH_MIN)}
      look={themeLook(id)}
      note={key === "growth" ? `전년과 올해 분기 매출이 모두 ${THEME_GROWTH_MIN}억원 이상인 회사만 비교했습니다.` : undefined}
    />
  );
}
