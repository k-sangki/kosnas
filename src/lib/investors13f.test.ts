import { describe, expect, it } from "vitest";
import { findInvestor, multiClassSummary, pieSlices, secFilingUrl, topConcentration, topText } from "./investors13f";

describe("13F 유명 투자자 데이터와 복수 주식 클래스 구분", () => {
  it("리루 포트폴리오에서 알파벳 Class A(GOOGL)와 Class C(GOOG)를 서로 다른 이름으로 구분하고 합산 비중을 계산한다", () => {
    const lilu = findInvestor("lilu")!;
    expect(lilu).toBeDefined();
    const top = topText(lilu, 5);
    expect(top).toContain("알파벳 A(구글)");
    expect(top).toContain("알파벳 C(구글)");

    const slices = pieSlices(lilu);
    const names = slices.map((s) => s.name);
    expect(names).toContain("알파벳 A(구글)");
    expect(names).toContain("알파벳 C(구글)");

    const multi = multiClassSummary(lilu);
    const alpha = multi.find((m) => m.company.includes("ALPHABET"));
    expect(alpha).toBeDefined();
    expect(alpha!.totalWeight).toBeGreaterThan(40);
    expect(topConcentration(lilu, 5)).toBeGreaterThan(50);
    expect(secFilingUrl(lilu.cik, lilu.accession)).toContain("sec.gov/Archives/edgar/data/");
  });
});
