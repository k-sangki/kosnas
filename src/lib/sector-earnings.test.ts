import { describe, expect, it } from "vitest";
import raw from "@/data/kr-sector-earnings.json";
import { sectorData } from "./sectors";
import { SECTOR_NOTES } from "./sector-notes";
import { GROWTH_MIN, rateRank, sectorEarnings, sectorFaq, sectorRates, sectorStats } from "./sector-earnings";

describe("섹터 종목과 분기 실적", () => {
  it("주소가 바뀌지 않는다: 섹터 순환과 같은 26개", () => {
    expect(sectorEarnings().sectors.map((s) => s.id).sort()).toEqual(sectorData("kr").sectors.map((s) => s.id).sort());
  });

  it("섹터마다 대장주·실적 순위·설명·비율이 있다", () => {
    for (const s of sectorEarnings().sectors) {
      // 고른 종목이 다른 섹터로 옮겨지거나 상장폐지되면 여기서 잡힌다
      expect(s.leaders.length, s.id).toBeGreaterThanOrEqual(3);
      const st = sectorStats(s);
      expect(st.byOp.length, s.id).toBeGreaterThan(0);
      for (const x of st.byGrowth) expect(Math.min(x.q.rev!, x.q.rev0!)).toBeGreaterThanOrEqual(GROWTH_MIN);
      expect(SECTOR_NOTES[s.id], s.id).toBeTruthy();
      expect(sectorFaq(s)[0][1]).toContain(s.leaders[0].name);
      expect(sectorRates(s)[0].p).toBe(sectorEarnings().period);
      expect(rateRank(s, "profit")!.n).toBeLessThanOrEqual(sectorEarnings().sectors.length);
      // 링크(#ind-…)가 가리키는 산업이 페이지에 있다
      const ids = new Set(s.industries.map((i) => i.id));
      for (const i of sectorData("kr").industries!.filter((x) => x.sector === s.id)) expect(ids.has(i.id), i.id).toBe(true);
    }
  });

  it("시세에서 온 값과 문구가 남아 있지 않다", () => {
    expect(JSON.stringify(raw)).not.toMatch(/"(close|chg|rs|capEok|fromHigh|ret|spark|x|y)"/);
    const text = JSON.stringify([SECTOR_NOTES, sectorEarnings().sectors.map((s) => [s.intro, s.leaders.map((x) => x.why), sectorFaq(s)])]);
    expect(text).not.toMatch(/시가총액|시총|등락률|52주|50일선|이동선|상대강도|RS |주도 칸|소외 칸|섹터 강도/);
  });
});
