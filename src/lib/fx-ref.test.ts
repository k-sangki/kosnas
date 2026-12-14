import { describe, expect, it } from "vitest";
import { fxRefTime } from "./night";
import { fxFromChart } from "./night-api";

const kst = (s: string) => Date.parse(`${s}+09:00`);

describe("fxRefTime (원/달러 = 전 거래일 서울 15:30)", () => {
  it("월요일 장중·장 뒤는 금요일 15:30", () => {
    expect(fxRefTime(kst("2026-12-14T17:22:00"))).toBe(kst("2026-12-11T15:30:00"));
    expect(fxRefTime(kst("2026-12-14T09:00:00"))).toBe(kst("2026-12-11T15:30:00"));
  });
  it("화요일 09:00 전(월요일 장의 새벽)은 여전히 금요일 15:30", () => {
    expect(fxRefTime(kst("2026-12-15T01:00:00"))).toBe(kst("2026-12-11T15:30:00"));
  });
  it("화요일 09:00부터는 월요일 15:30", () => {
    expect(fxRefTime(kst("2026-12-15T09:05:00"))).toBe(kst("2026-12-14T15:30:00"));
  });
  it("주말은 금요일 장의 기준(목요일 15:30)", () => {
    expect(fxRefTime(kst("2026-12-13T12:00:00"))).toBe(kst("2026-12-10T15:30:00"));
  });
});

describe("fxFromChart", () => {
  it("기준 시각까지 끝난 5분봉 종가와 마지막 값", () => {
    const now = kst("2026-12-14T17:22:00");
    const t0 = kst("2026-12-11T15:20:00") / 1000;
    const j = { chart: { result: [{ timestamp: [t0, t0 + 300, t0 + 600, now / 1000 - 120], indicators: { quote: [{ close: [1330, 1331.5, 1332, 1323.9] }] } }] } };
    expect(fxFromChart(j, now)).toEqual({ now: 1323.9, close: 1331.5 });
  });
  it("기준 시각 근처 봉이 없으면 null", () => {
    const now = kst("2026-12-14T17:22:00");
    const j = { chart: { result: [{ timestamp: [kst("2026-12-10T10:00:00") / 1000, now / 1000], indicators: { quote: [{ close: [1320, 1323] }] } }] } };
    expect(fxFromChart(j, now)).toBeNull();
    expect(fxFromChart(null, now)).toBeNull();
  });
});
