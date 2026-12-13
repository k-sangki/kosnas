/**
 * 머리줄 시계의 '최종 업데이트'(2026-12-14 SK: 들어와서 본 숫자가 지금 것인지 의심된다).
 * 실시간 화면이 자료를 받을 때마다 그 자료의 시각을 알리고, 머리줄 시계가 그것을 보여 준다.
 */
let last = 0;
const subs = new Set<() => void>();

export function announce(at: number | undefined) {
  const t = typeof at === "number" && at > 0 ? at : Date.now();
  if (t === last) return;
  last = t;
  subs.forEach((f) => f());
}

export function subscribeStamp(f: () => void) {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
}

export const getStamp = () => last;
