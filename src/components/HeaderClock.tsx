"use client";

import { useSyncExternalStore } from "react";
import { getStaleAfter, getStamp, subscribeStamp } from "@/lib/live-stamp";

// 1초마다 바뀌는 지금 시각(서버에서는 그리지 않는다 — 0이면 빈 칸)
let now = 0;
const tickSubs = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | undefined;
function subscribeTick(f: () => void) {
  tickSubs.add(f);
  if (!timer) {
    now = Date.now();
    timer = setInterval(() => {
      now = Date.now();
      tickSubs.forEach((g) => g());
    }, 1000);
  }
  return () => {
    tickSubs.delete(f);
    if (!tickSubs.size && timer) {
      clearInterval(timer);
      timer = undefined;
    }
  };
}

const kst = (t: number) => new Date(t + 9 * 3600_000);
const two = (n: number) => String(n).padStart(2, "0");
const hms = (t: number) => {
  const d = kst(t);
  return `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}:${two(d.getUTCSeconds())}`;
};

/**
 * 로고 오른쪽 지금 시각(한국 시각)과 이 화면 자료의 최종 업데이트(2026-12-14 SK).
 * 실시간 자료가 그 화면의 갱신 간격보다 오래(최소 1분) 멈추면 점이 주황색이 된다.
 */
export function HeaderClock() {
  const t = useSyncExternalStore(subscribeTick, () => now, () => 0);
  const at = useSyncExternalStore(subscribeStamp, getStamp, () => 0);
  const limit = useSyncExternalStore(subscribeStamp, getStaleAfter, () => 60_000);
  if (!t) return <span className="hclock" aria-hidden />;
  const stale = at > 0 && t - at > limit;
  return (
    <span className="hclock" suppressHydrationWarning>
      <b>{hms(t).slice(0, 5)}</b>
      {at > 0 && (
        <small className={stale ? "stale" : ""}>
          <i aria-hidden />
          {hms(at).slice(0, 5)} 업데이트
        </small>
      )}
    </span>
  );
}
