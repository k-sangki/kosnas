import { describe, expect, it } from "vitest";
import { THEMES, findTheme, themeData, themeFaq, themeMarketRet, themeSeoTitle, themeStats } from "./themes";
import { THEME_GUIDES } from "./theme-guides";

describe("테마 관련주 데이터와 통계", () => {
  it("핵심 4개 테마(nuclear, ess, robot, quantum)는 심층 가이드와 거래대금·실적 데이터를 갖는다", () => {
    for (const id of ["nuclear", "ess", "robot", "quantum"]) {
      const t = findTheme(id)!;
      expect(t).toBeDefined();
      expect((THEME_GUIDES[id] ?? []).length).toBeGreaterThanOrEqual(3);
      const { stocks } = themeData(id);
      expect(stocks.length).toBeGreaterThan(0);
      expect(stocks.some((s) => s.medValEok != null)).toBe(true);
      const st = themeStats(stocks);
      expect(st.top3CapShare).toBeGreaterThan(0);
      expect(st.byVal.length).toBeGreaterThan(0);
      expect(themeSeoTitle(t, stocks.length)).not.toContain("코스나스");
    }
    expect(themeMarketRet["20"]).not.toBeUndefined();
  });

  it("모든 테마의 FAQ가 객관적 기준(시총·거래대금·관련 사업)을 안내한다", () => {
    for (const t of THEMES) {
      const faq = themeFaq(t);
      expect(faq.length).toBeGreaterThanOrEqual(3);
      expect(faq[0][1]).toContain("시가총액");
    }
  });
});
