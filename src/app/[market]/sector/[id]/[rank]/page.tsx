import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RankPage } from "@/components/RankPage";
import { rankKeys, rankMeta, rankRows } from "@/lib/earn-rank";
import { periodText } from "@/lib/earnings";
import { GROWTH_MIN, findEarnSector, noRevenue, sectorEarnings } from "@/lib/sector-earnings";
import { sectorLook } from "@/lib/sector-look";

/** 섹터 페이지 '실적 상위'의 한 부문을 50위까지 */
export const dynamicParams = false;

export function generateStaticParams() {
  return sectorEarnings().sectors.flatMap((s) => rankKeys(noRevenue(s.id)).map((rank) => ({ market: "kr", id: s.id, rank })));
}

export async function generateMetadata({ params }: PageProps<"/[market]/sector/[id]/[rank]">): Promise<Metadata> {
  const { id, rank } = await params;
  const s = findEarnSector(id);
  const key = rankKeys(noRevenue(id)).find((k) => k === rank);
  return s && key ? rankMeta(`${s.name} 섹터`, key, `/kr/sector/${id}`, periodText(sectorEarnings().period)) : {};
}

export default async function SectorRankPage({ params }: PageProps<"/[market]/sector/[id]/[rank]">) {
  const { market, id, rank } = await params;
  const s = findEarnSector(id);
  const keys = rankKeys(noRevenue(id));
  const key = keys.find((k) => k === rank);
  if (market !== "kr" || !s || !key) notFound();
  const { period } = sectorEarnings();
  return (
    <RankPage
      name={`${s.name} 섹터`}
      path={`/kr/sector/${id}`}
      keys={keys}
      active={key}
      period={periodText(period)}
      rows={rankRows(s.stocks, period, key, GROWTH_MIN)}
      look={sectorLook(id)}
      note={key === "growth" ? `증가율은 전년 같은 분기 대비, 분기 매출 ${GROWTH_MIN}억원 이상인 회사만 비교했습니다.` : undefined}
    />
  );
}
