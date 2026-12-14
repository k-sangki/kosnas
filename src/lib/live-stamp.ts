/**
 * 머리줄 시계의 '최종 업데이트'(2026-12-14 SK: 들어와서 본 숫자가 지금 것인지 의심된다).
 * 실시간 화면이 자료를 받을 때마다 그 자료의 시각을 알리고, 머리줄 시계가 그것을 보여 준다.
 *
 * 2026-12-14 검색·신뢰성 진단:
 * - 화면마다 다시 받는 간격이 달라(야간 5초, 24시간 시세 30초, 미장 마감 뒤 5분) '멈춤' 판단 기준을 함께 알린다.
 * - 실시간 화면을 떠나면 지운다(정적 페이지로 옮긴 뒤 지난 시각이 남아 1분 뒤 '멈춤' 점이 켜지던 문제).
 */
let last = 0;
/** 이 시간(ms)이 지나도록 새 자료가 없으면 멈춘 것으로 본다 */
let staleAfter = 60_000;
const subs = new Set<() => void>();

const emit = () => subs.forEach((f) => f());

/**
 * 자료 시각을 알린다. at이 없으면 지금 시각을 쓴다(자료 시각이 없는 응답).
 * pollMs: 그 화면이 자료를 다시 받는 간격. 그 두 배(최소 1분)를 넘기면 멈춤으로 본다.
 */
export function announce(at: number | undefined, pollMs = 5_000) {
  const t = typeof at === "number" && at > 0 ? at : Date.now();
  const nextStale = Math.max(60_000, pollMs * 2 + 15_000);
  if (t === last && nextStale === staleAfter) return;
  last = t;
  staleAfter = nextStale;
  emit();
}

/** 실시간 화면이 사라질 때 부른다. 다른 화면에서 지난 시각이 남지 않게 한다 */
export function clearStamp() {
  if (!last) return;
  last = 0;
  staleAfter = 60_000;
  emit();
}

export function subscribeStamp(f: () => void) {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
}

export const getStamp = () => last;
export const getStaleAfter = () => staleAfter;
