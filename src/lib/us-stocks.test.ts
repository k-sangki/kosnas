import { describe, expect, it } from "vitest";
import { LIVE_QUOTES } from "./live-quotes";
import { shownQuote } from "./us-stocks-api";
import { US_STOCKS, famousHolders, firmName, firstFiling, holdersOf, holdersSummary, topic, usdBig } from "./us-stocks";

describe("미국 종목 13F 기관 보유", () => {
  it("종목 주소가 겹치지 않고 모두 보유 자료가 있다(13F 기준일 뒤 상장 종목은 빼고)", () => {
    expect(new Set(US_STOCKS.map((s) => s.slug)).size).toBe(US_STOCKS.length);
    for (const s of US_STOCKS) {
      if (firstFiling(s)) continue;
      const h = holdersOf(s.ticker);
      expect(h, s.ticker).not.toBeNull();
      expect(h!.top.length).toBeGreaterThan(5);
      expect(h!.top[0].value).toBeGreaterThanOrEqual(h!.top[1].value);
    }
  });
  it("기존 24시간 시세 페이지(엔비디아·테슬라·마이크론·TSMC)는 같은 주소를 그대로 쓴다", () => {
    for (const slug of ["nvidia", "tesla", "micron", "tsmc"]) {
      expect(US_STOCKS.some((s) => s.slug === slug)).toBe(true);
      expect(LIVE_QUOTES.some((q) => q.slug === slug)).toBe(true);
    }
  });
  it("예탁증서는 회사 지분율을 내지 않는다", () => {
    for (const s of US_STOCKS.filter((x) => x.adr)) expect(holdersOf(s.ticker)!.pct).toBeNull();
  });
  it("13F 기준일 뒤 상장 종목은 첫 신고 시기를 알려 준다", () => {
    expect(firstFiling({ listed: "2026-11-19" })).toEqual({ quarter: "2026년 4분기", open: "2027년 2월 중순" });
    expect(firstFiling({ listed: "2026-06-12" })).toBeNull();
    expect(firstFiling({})).toBeNull();
    expect(topic("앤트로픽")).toBe("앤트로픽은");
    expect(topic("스페이스X")).toBe("스페이스X는");
    expect(holdersSummary(US_STOCKS.find((s) => s.ticker === "ANT")!)).toMatch(/2027년 2월 중순에 공개/);
  });
  it("기관 이름·금액 표시", () => {
    expect(firmName("VANGUARD CAPITAL MANAGEMENT LLC").ko).toBe("뱅가드");
    expect(firmName("PRICE T ROWE ASSOCIATES INC /MD/")).toEqual({ ko: "T. 로우 프라이스", en: "PRICE T ROWE ASSOCIATES INC" });
    expect(firmName("Some Small Advisors LLC").ko).toBeNull();
    expect(usdBig(3.5885e12)).toBe("3.59조 달러");
    expect(usdBig(9.12e11)).toBe("9,120억 달러");
    expect(holdersSummary(US_STOCKS.find((s) => s.ticker === "MU")!)).toMatch(/기관 [\d,]+곳이 마이크론 주식/);
  });
  it("유명 투자자는 비중 큰 순", () => {
    const f = famousHolders("NVDA");
    expect(f.length).toBeGreaterThan(0);
    for (let i = 1; i < f.length; i++) expect(f[i - 1].weight).toBeGreaterThanOrEqual(f[i].weight);
  });
  it("평일은 지금 가격 vs 직전 마감, 주말은 금요일 마감 vs 그 전 마감", () => {
    const q = { price: 110, close: 100, prev: 80 };
    expect(shownQuote(q, false)).toMatchObject({ price: 110, base: 100 });
    expect(shownQuote(q, false)!.chg).toBeCloseTo(10);
    expect(shownQuote(q, true)).toMatchObject({ price: 100, base: 80 });
    expect(shownQuote(q, true)!.chg).toBeCloseTo(25);
    expect(shownQuote({ price: null, close: null, prev: null }, false)).toBeNull();
  });
});
