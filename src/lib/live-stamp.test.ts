import { describe, expect, it } from "vitest";
import { announce, clearStamp, getStaleAfter, getStamp, subscribeStamp } from "./live-stamp";

describe("live-stamp", () => {
  it("화면 폴링 간격에 따라 멈춤 기준을 계산하고, 화면 이탈 시 초기화한다", () => {
    let calls = 0;
    const off = subscribeStamp(() => {
      calls++;
    });
    clearStamp();
    calls = 0;

    announce(1_700_000_000_000, 5_000);
    expect(getStamp()).toBe(1_700_000_000_000);
    expect(getStaleAfter()).toBe(60_000);
    expect(calls).toBe(1);

    announce(1_700_000_010_000, 30_000);
    expect(getStaleAfter()).toBe(75_000);

    announce(1_700_000_020_000, 300_000);
    expect(getStaleAfter()).toBe(615_000);

    clearStamp();
    expect(getStamp()).toBe(0);
    expect(getStaleAfter()).toBe(60_000);
    off();
  });
});
