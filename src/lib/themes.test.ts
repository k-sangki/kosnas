import { describe, expect, it } from "vitest";
import { eokText, opChange, pct, periodText, revYoY } from "./earnings";
import { THEMES, themeData, themeFaq, themeLeaders, themePeriod, themeSeoTitle, themeStats } from "./themes";
import { THEME_GUIDES } from "./theme-guides";
import raw from "@/data/kr-themes.json";

const q = (rev: number | null, op: number | null, rev0: number | null, op0: number | null) => ({ p: "2026.3Q", rev, op, net: null, rev0, op0 });

describe("테마 관련주 실적", () => {
  it("모든 테마에 대장주(고른 까닭)와 실적 순위가 있다", () => {
    for (const t of THEMES) {
      const stocks = themeData(t.id);
      const st = themeStats(stocks);
      // 고른 종목이 목록에서 빠지면(상장폐지·코드 오타) 여기서 잡힌다
      expect(themeLeaders(t).length, t.id).toBe(t.leaders.length);
      expect(t.leaders.length).toBeGreaterThanOrEqual(3);
      expect(st.byOp.length, t.id).toBeGreaterThan(0);
      expect(st.profit + st.loss).toBeLessThanOrEqual(stocks.length);
      const faq = themeFaq(t);
      expect(faq[0][0]).toContain("대장주");
      expect(faq[0][1]).toContain(themeLeaders(t)[0].name);
    }
  });

  it("시세에서 온 값과 문구가 남아 있지 않다", () => {
    expect(JSON.stringify(raw)).not.toMatch(/"(close|chg|rs|capEok|medValEok|fromHigh|ret|spark)"/);
    const text = JSON.stringify([THEME_GUIDES, THEMES.map((t) => [themeSeoTitle(t, 1), themeFaq(t)])]);
    expect(text).not.toMatch(/시가총액|시총|거래대금|등락률|52주|이동평균/);
  });

  it("숫자 표기", () => {
    expect(eokText(16441.3)).toBe("1.6조");
    expect(eokText(9999.7)).toBe("1.0조");
    expect(eokText(-134)).toBe("-134억");
    expect(eokText(2.2)).toBe("2.2억");
    expect(eokText(null)).toBe("-");
    expect(pct(-0.03)).toBe("0%");
    expect(pct(1050)).toBe("+1,050%");
    expect(periodText("2026.3Q")).toBe("2026년 3분기");
    expect(themePeriod).toMatch(/^\d{4}\.\dQ$/);
  });

  it("전년 대비", () => {
    expect(revYoY(q(130, 1, 100, 1))).toBeCloseTo(30);
    expect(revYoY(q(130, 1, null, 1))).toBeNull();
    expect(opChange(q(1, 5, 1, -3))).toBe("흑자전환");
    expect(opChange(q(1, -5, 1, 3))).toBe("적자전환");
    expect(opChange(q(1, -5, 1, -3))).toBe("적자 지속");
    expect(opChange(q(1, 13, 1, 10))).toBe("+30%");
  });
});
