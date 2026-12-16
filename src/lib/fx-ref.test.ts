import { describe, expect, it } from "vitest";
import { currentFxSlot, fxRefTime, kstIsoDay, nextFxAlarm } from "./night";

const kst = (s: string) => Date.parse(`${s}+09:00`);

describe("fxRefTime (원/달러 = 전 거래일 서울 15:30)", () => {
  it("월요일 장중·장 뒤는 금요일 15:30", () => {
    expect(fxRefTime(kst("2026-12-14T17:22:00"))).toBe(kst("2026-12-11T15:30:00"));
    expect(fxRefTime(kst("2026-12-14T09:00:00"))).toBe(kst("2026-12-11T15:30:00"));
    expect(kstIsoDay(fxRefTime(kst("2026-12-14T17:22:00")))).toBe("2026-12-11");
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

describe("nextFxAlarm (평일 09:00·15:30 KST DO 알람 예약)", () => {
  it("평일 09:00 전은 당일 09:00, 09:00~15:30 전은 당일 15:30", () => {
    expect(nextFxAlarm(kst("2026-12-16T08:59:59"))).toBe(kst("2026-12-16T09:00:00"));
    expect(nextFxAlarm(kst("2026-12-16T09:00:00"))).toBe(kst("2026-12-16T15:30:00"));
    expect(nextFxAlarm(kst("2026-12-16T15:29:59"))).toBe(kst("2026-12-16T15:30:00"));
  });
  it("평일 15:30 이후는 다음 평일 09:00, 금요일 15:30 이후·주말은 월요일 09:00", () => {
    expect(nextFxAlarm(kst("2026-12-16T15:30:00"))).toBe(kst("2026-12-17T09:00:00"));
    expect(nextFxAlarm(kst("2026-12-18T15:30:00"))).toBe(kst("2026-12-21T09:00:00"));
    expect(nextFxAlarm(kst("2026-12-19T12:00:00"))).toBe(kst("2026-12-21T09:00:00"));
    expect(nextFxAlarm(kst("2026-12-20T23:59:00"))).toBe(kst("2026-12-21T09:00:00"));
  });
});

describe("currentFxSlot (스냅샷 저장 구간 판별)", () => {
  it("평일 09:00·15:30 구간만 슬롯을 반환하고 그 외·주말은 null", () => {
    expect(currentFxSlot(kst("2026-12-16T08:59:30"))).toEqual({ day: "2026-12-16", slot: "0900" });
    expect(currentFxSlot(kst("2026-12-16T09:00:05"))).toEqual({ day: "2026-12-16", slot: "0900" });
    expect(currentFxSlot(kst("2026-12-16T09:15:00"))).toBeNull();
    expect(currentFxSlot(kst("2026-12-16T15:30:00"))).toEqual({ day: "2026-12-16", slot: "1530" });
    expect(currentFxSlot(kst("2026-12-16T15:44:59"))).toEqual({ day: "2026-12-16", slot: "1530" });
    expect(currentFxSlot(kst("2026-12-16T15:45:00"))).toBeNull();
    expect(currentFxSlot(kst("2026-12-19T09:00:00"))).toBeNull();
  });
});
