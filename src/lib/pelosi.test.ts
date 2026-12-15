import { describe, expect, it } from "vitest";
import { PELOSI, pelosiFor, pelosiHoldings, pelosiSlices, rangeText, tradeNote } from "./pelosi";

describe("낸시 펠로시 재산·거래 신고", () => {
  it("금액 구간을 한국어로", () => {
    expect(rangeText(5_000_001, 25_000_000)).toBe("500만~2,500만 달러");
    expect(rangeText(50_000_001, null)).toBe("5,000만 달러 넘게");
    expect(rangeText(0, 0)).toBe("가치 신고 없음");
  });
  it("보유는 추정 가운데 값 큰 순, 파이 합은 100", () => {
    const r = pelosiHoldings();
    expect(r.length).toBeGreaterThan(5);
    for (let i = 1; i < r.length; i++) expect(r[i - 1].est).toBeGreaterThanOrEqual(r[i].est);
    const sum = pelosiSlices().reduce((s, x) => s + x.weight, 0);
    expect(sum).toBeCloseTo(100, 5);
  });
  it("거래 설명을 짧게", () => {
    const t = PELOSI.trades.find((x) => /call options with a strike/.test(x.desc ?? ""));
    if (t) expect(tradeNote(t)).toMatch(/콜옵션 [\d,]+계약 매수/);
    expect(pelosiFor("NVDA")?.holding).toBeTruthy();
  });
});
