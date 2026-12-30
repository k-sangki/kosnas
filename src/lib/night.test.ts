import { describe, expect, it } from "vitest";
import fx from "./fixtures/night-20261020.json";
import fx22 from "./fixtures/night-20261022.json";
import {
  assemble,
  currentFxSlot,
  nextFxAlarm,
  boardState,
  untilText,
  dayBounds,
  windowSpark,
  chartEnd,
  timeTicks,
  carryFactor,
  basisFactor,
  frontExpiry,
  isExpiryDay,
  nightClose,
  nightWindow,
  premiumAt,
  priceAt,
  stepFor,
  usOpenIn,
  valueAt,
  hhmm,
  cmeFridayClose,
  weekendRef,
  lastRefTime,
  closeTime,
  fridayRef,
  usWeekend,
  closedTradeWord,
  fxRefTime,
  kstDayName,
  nyDayName,
  refPrice,
  REF_RULES,
  type Candle,
} from "./night";

const kst = (s: string) => Date.parse(`${s}+09:00`);
const toCandles = (rows: number[][]) => rows.map(([t, c]) => ({ t, c }));
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;

describe("야간 구간", () => {
  it("평일 저녁은 그날 15:45 ~ 다음 날 09:00, 진행 중", () => {
    const w = nightWindow(kst("2026-10-20T22:00:00"));
    expect(w.start).toBe(kst("2026-10-20T15:45:00"));
    expect(w.end).toBe(kst("2026-10-21T09:00:00"));
    expect(w.live).toBe(true);
  });
  it("장중에는 지난밤 구간을 끝난 것으로", () => {
    const w = nightWindow(kst("2026-10-21T12:00:00"));
    expect(w.start).toBe(kst("2026-10-20T15:45:00"));
    expect(w.live).toBe(false);
  });
  it("금요일 밤은 월요일 09:00까지, 주말 내내 진행 중", () => {
    const w = nightWindow(kst("2026-10-25T10:00:00")); // 일요일
    expect(w.start).toBe(kst("2026-10-23T15:45:00"));
    expect(w.end).toBe(kst("2026-10-26T09:00:00"));
    expect(w.live).toBe(true);
    expect(stepFor(w, w.end)).toBe(60_000); // 65시간 = 3,915분이라 1분봉으로 된다
  });
  it("월요일 새벽은 금요일 구간", () => {
    expect(nightWindow(kst("2026-10-26T03:00:00")).start).toBe(kst("2026-10-23T15:45:00"));
  });
  it("미국 개장: 서머타임 22:30, 표준시 23:30", () => {
    expect(hhmm(usOpenIn(nightWindow(kst("2026-10-20T20:00:00")))!)).toBe("22:30");
    expect(hhmm(usOpenIn(nightWindow(kst("2026-11-10T20:00:00")))!)).toBe("23:30");
  });
});

describe("추정선", () => {
  const now = kst("2026-10-21T06:00:00");
  const win = nightWindow(now);
  const candles = { EWY: toCandles(fx.EWY), KR200: toCandles(fx.KR200) };
  const d = assemble(now, win, candles, { EWY: null, KR200: null })!;

  it("기준가 자료가 없으면 이전 방식: 기준점은 15:44 시작 1분봉(15:45 마감)의 KR200", () => {
    expect(d.method).toBe("blend");
    expect(d.baseKind).toBe("est");
    expect(priceAt(candles.KR200, win.start)!.t).toBe(kst("2026-10-20T15:44:00"));
    expect(d.base).toBe(priceAt(candles.KR200, win.start)!.c);
    expect(d.points[0][0]).toBe(win.start);
  });

  it("2026-10-20 밤 esignal 야간 추정가와 평균 0.5%, 최대 1% 안에서 같이 움직인다", () => {
    const at = new Map(d.points.map((p) => [Math.floor((p[0] - 60_000) / 60_000) * 60_000, p[1]]));
    const errs = (fx.esignal as number[][])
      .map(([t, v]) => {
        const ours = at.get(Math.floor(t / 60_000) * 60_000);
        return ours == null ? null : Math.abs(ours / v - 1);
      })
      .filter((e): e is number => e != null);
    expect(errs.length).toBeGreaterThan(100);
    expect(errs.reduce((a, b) => a + b, 0) / errs.length).toBeLessThan(0.005);
    expect(Math.max(...errs)).toBeLessThan(0.01);
  });

  it("지금 가격을 끝점으로 붙인다", () => {
    const live = { ...win, live: true };
    const t = kst("2026-10-21T06:00:30");
    const e = assemble(t, live, candles, { EWY: 160, KR200: 900 })!;
    const last = e.points[e.points.length - 1];
    expect(last[2]).toBe(900);
    expect(last[1]).toBeCloseTo(e.base * Math.sqrt((160 / priceAt(candles.EWY, win.start)!.c) * (900 / e.base)), 1);
  });
});

describe("만기·베이시스", () => {
  it("다음 분기 만기는 3·6·9·12월 둘째 목요일 15:45", () => {
    expect(frontExpiry(kst("2026-10-22T15:45:00"))).toBe(kst("2026-12-10T15:45:00"));
    expect(frontExpiry(kst("2026-12-10T15:44:00"))).toBe(kst("2026-12-10T15:45:00"));
    expect(frontExpiry(kst("2026-12-10T15:45:00"))).toBe(kst("2027-03-11T15:45:00"));
    expect(frontExpiry(kst("2026-01-05T09:00:00"))).toBe(kst("2026-03-12T15:45:00"));
  });
  it("2026-10-22 배율은 만기까지 49일 몫(1.0023)", () => {
    expect(carryFactor(kst("2026-10-22T15:45:00"))).toBeCloseTo(1 + (0.0171 * 49) / 365, 10);
  });
  it("basisFactor: 선물·현물 종가가 있으면 실측 베이시스(연말 배당락 백워데이션 포함)를 쓰고, 없거나 3% 초과면 carryFactor로 폴백", () => {
    const t = kst("2026-12-16T15:45:00");
    // 2026-12-16 실제 3월물 종가 765.45 / 현물 종가 771.85 = 0.991708 (-0.83% 백워데이션)
    expect(basisFactor(t, 765.45, 771.85)).toBeCloseTo(765.45 / 771.85, 10);
    // 현물 종가가 없으면 기존 carryFactor 폴백
    expect(basisFactor(t, 765.45, null)).toBe(carryFactor(t));
    expect(basisFactor(t, null, 771.85)).toBe(carryFactor(t));
    // 3% 넘게 벗어나는 이상치면 carryFactor 폴백
    expect(basisFactor(t, 700, 771.85)).toBe(carryFactor(t));
  });
  it("만기일 밤만 주간 종가를 쓰지 않는다", () => {
    expect(isExpiryDay(nightWindow(kst("2026-12-10T20:00:00")))).toBe(true);
    expect(isExpiryDay(nightWindow(kst("2026-12-11T20:00:00")))).toBe(false);
  });
  it("야간 마감은 다음 날 06:00, 금요일 밤은 토요일 06:00", () => {
    expect(nightClose(nightWindow(kst("2026-10-22T20:00:00")))).toBe(kst("2026-10-23T06:00:00"));
    expect(nightClose(nightWindow(kst("2026-10-25T12:00:00")))).toBe(kst("2026-10-24T06:00:00"));
  });
});

describe("시간별 프리미엄", () => {
  // 원천의 정산 시각은 정각에서 몇십 ms 늦다
  const p = premiumAt(
    [
      { t: kst("2026-10-22T21:00:00") + 62, p: 0.002 },
      { t: kst("2026-10-22T22:00:00") + 61, p: 0.001 },
    ],
    0.003,
  );
  it("정각에 끝나는 그 시간의 평균", () => {
    expect(p(kst("2026-10-22T20:30:00"))).toBe(0.002);
    expect(p(kst("2026-10-22T21:00:00"))).toBe(0.002);
    expect(p(kst("2026-10-22T21:01:00"))).toBe(0.001);
  });
  it("아직 정산 전인 지금 시간은 지금 프리미엄, 앞쪽 빈 시간은 가장 이른 값", () => {
    expect(p(kst("2026-10-22T22:30:00"))).toBe(0.003);
    expect(p(kst("2026-10-22T18:30:00"))).toBe(0.002);
  });
});

describe("기준가 방식(2026-10-22 밤)", () => {
  const candles = { EWY: toCandles(fx22.EWY), KR200: toCandles(fx22.KR200) };
  const prem = fx22.premium.map(([t, p]) => ({ t, p }));
  const now = kst("2026-10-22T23:30:00");
  const win = nightWindow(now);
  const fair = { oracle: null, premium: null, prem, close: fx22.close };
  const d = assemble(now, { ...win, live: false }, candles, {}, 60_000, fair)!;
  const f = carryFactor(win.start);

  it("등락률 기준은 KRX 주간 종가(857.00)", () => {
    expect(d.method).toBe("fair");
    expect(d.baseKind).toBe("close");
    expect(d.base).toBe(857);
    expect(d.points[0][0]).toBe(win.start);
  });

  it("지난 시각 값은 그때 기록한 KR200 기준가 × 배율과 평균 0.15%, 최대 0.4% 안", () => {
    const errs = fx22.oracle.map(([t, o]) => Math.abs(valueAt(d.points, t)! / (o * f) - 1));
    expect(errs.length).toBeGreaterThan(50);
    expect(mean(errs)).toBeLessThan(0.0015);
    expect(Math.max(...errs)).toBeLessThan(0.004);
  });

  it("지금 값은 지금 KR200 기준가 × 배율", () => {
    const t = kst("2026-10-22T23:29:30");
    const e = assemble(t, { ...win, live: true }, candles, { EWY: 151.37, KR200: 855.98 }, 60_000, { ...fair, oracle: 855.13 })!;
    expect(e.est).toBeCloseTo(855.13 * f, 1);
    expect(e.chgPct).toBeCloseTo(((855.13 * f) / 857 - 1) * 100, 1);
  });

  it("현물 종가(spotClose)가 주어지면 실측 베이시스(선물 종가 ÷ 현물 종가)로 백워데이션을 정확히 반영한다", () => {
    const t = kst("2026-10-22T23:29:30");
    const spotClose = 864.2; // 선물 종가 857 < 현물 864.2 (-0.83% 백워데이션 상황)
    const e = assemble(t, { ...win, live: true }, candles, { EWY: 151.37, KR200: 864.2 }, 60_000, {
      ...fair,
      oracle: 864.2,
      spotClose,
    })!;
    expect(e.factor).toBeCloseTo(857 / 864.2, 5);
    expect(e.est).toBeCloseTo(857, 1);
    expect(e.chgPct).toBeCloseTo(0, 1);
  });

  it("주간 종가가 15:45 추정값과 3% 넘게 다르면 15:45 추정값을 기준으로", () => {
    const e = assemble(now, { ...win, live: false }, candles, {}, 60_000, { ...fair, close: 800 })!;
    expect(e.baseKind).toBe("est");
    expect(e.base).toBe(e.points[0][1]);
  });
});

describe("기준가 방식 06:00 뒤", () => {
  // 06:00 전: EWY 150·KR200 860, 06:00 뒤: EWY +2%·KR200 +1%
  const win = nightWindow(kst("2026-10-22T20:00:00"));
  const close = nightClose(win);
  const ewy: Candle[] = [];
  const kr: Candle[] = [];
  for (let t = win.start - 5 * 60_000; t < win.end; t += 60_000) {
    ewy.push({ t, c: t < close ? 150 : 153 });
    kr.push({ t, c: t < close ? 860 : 868.6 });
  }
  const prem = [{ t: close, p: 0.002 }];
  const fair = { oracle: null, premium: 0.002, prem, close: 857 };
  const f = carryFactor(win.start);
  const v06 = Math.round((860 / 1.002) * f * 100) / 100;

  it("06:00까지는 체결가 ÷ (1 + 프리미엄) × 배율, 06:00 값이 at0600", () => {
    const d = assemble(win.end, { ...win, live: false }, { EWY: ewy, KR200: kr }, {}, 60_000, fair)!;
    expect(valueAt(d.points, kst("2026-10-23T03:00:00"))).toBe(v06);
    expect(d.at0600).toBe(v06);
    expect(valueAt(d.points, kst("2026-10-23T07:00:00"))).toBeCloseTo(v06 * Math.sqrt(1.02 * 1.01), 1);
  });

  it("06:00 뒤 지금 값은 06:00 값에 EWY·KR200 표시 가격 등락을 반반 섞는다", () => {
    const now = kst("2026-10-23T08:00:30");
    const d = assemble(
      now,
      { ...win, live: true },
      { EWY: ewy.filter((k) => k.t < now), KR200: kr.filter((k) => k.t < now) },
      { EWY: 156, KR200: 877.2 },
      60_000,
      {
        ...fair,
        oracle: 999,
      },
    )!;
    expect(d.est).toBeCloseTo(v06 * Math.sqrt((156 / 150) * (877.2 / 860)), 1);
  });
  it("장중(09:00 뒤)에는 추정선을 지금까지 잇고 지금 값은 기준가 × 배율, 09:00 값은 at0900", () => {
    const now = win.end + 90 * 60_000; // 10:30
    const day = [...kr];
    for (let t = win.end; t < now; t += 60_000) day.push({ t, c: 880 });
    const ew = [...ewy];
    for (let t = win.end; t < now; t += 60_000) ew.push({ t, c: 153 });
    const d = assemble(now, { ...win, live: false }, { EWY: ew, KR200: day }, {}, 60_000, { ...fair, oracle: 878 })!;
    const at09 = valueAt(d.points.filter((p) => p[0] <= win.end), win.end);
    expect(d.at0900).toBe(at09);
    expect(d.est).toBe(Math.round(878 * f * 100) / 100);
    expect(valueAt(d.points, win.end + 30 * 60_000)).toBe(Math.round((880 / 1.002) * f * 100) / 100);
  });
});

describe("windowSpark", () => {
  const win = { start: 0, end: 1000, live: true };
  it("가로 위치는 야간 구간 안의 시각 비율이라 지금 뒤는 비어 있다", () => {
    expect(windowSpark(win, 10, [[100, 11], [200, 12]], [300, 13])).toEqual({ spark: [10, 11, 12, 13], sparkT: [0, 0.1, 0.2, 0.3] });
  });
  it("구간이 끝났으면 끝까지 찬다", () => {
    expect(windowSpark({ ...win, live: false }, 10, [[500, 11], [1000, 12]], null)?.sparkT).toEqual([0, 0.5, 1]);
  });
  it("구간이 끝난 장중에는 지금 가격까지 이어 그리고 가로축도 지금까지 늘린다", () => {
    expect(windowSpark({ ...win, live: false }, 10, [[500, 11], [1000, 12]], [2000, 13])).toEqual({ spark: [10, 11, 12, 13], sparkT: [0, 0.25, 0.5, 1] });
  });
  it("점이 하나뿐이면 그리지 않는다", () => {
    expect(windowSpark(win, 10, [], null)).toBeUndefined();
  });
});

describe("장중 작은 카드", () => {
  it("야간 구간이 끝난 뒤(장중)에도 입력 종목 선 차트는 지금 가격에서 끝난다", () => {
    const win = { start: 0, end: 10 * 60_000, live: false };
    const cs = Array.from({ length: 15 }, (_, k) => ({ t: (k - 1) * 60_000, c: 100 + k }));
    const now = 14.5 * 60_000;
    const d = assemble(now, win, { EWY: cs, KR200: cs, SMSN: cs }, { EWY: 120, KR200: 120, SMSN: 120 })!;
    const i = d.inputs.find((x) => x.coin === "SMSN")!;
    expect(i.spark!.at(-1)).toBe(120);
    expect(i.sparkT!.at(-1)).toBe(1);
    // 아직 끝나지 않은 봉(14:00~15:00)은 넣지 않아 가로 위치가 거꾸로 가지 않는다
    expect([...i.sparkT!].sort((a, b) => a - b)).toEqual(i.sparkT);
  });
});

describe("chartEnd · timeTicks", () => {
  // 2026-10-23(금) 15:45 KST ~ 10-26(월) 09:00
  const fri = nightWindow(Date.UTC(2026, 9, 23, 7, 0));
  const h = 3600_000;
  it("주말을 낀 구간도 처음에는 토요일 09:00까지만, 그 뒤로는 마지막 점까지", () => {
    expect(fri.end - fri.start).toBe(65.25 * h);
    expect(chartEnd(fri, fri.start + h)).toBe(fri.start + 17.25 * h);
    expect(chartEnd(fri, fri.start + 30 * h)).toBe(fri.start + 30 * h);
    expect(chartEnd(fri, fri.end + h)).toBe(fri.end);
  });
  it("눈금은 겹치지 않는 간격으로 KST 정시에", () => {
    const t = timeTicks(fri.start, fri.start + 17.25 * h, 300);
    expect(t.map((k) => k.label)).toEqual(["18:00", "21:00", "00:00", "03:00", "06:00"]);
    const w = timeTicks(fri.start, fri.end, 300);
    expect(w.map((k) => k.label)).toEqual(["토", "12:00", "일", "12:00", "월"]);
  });
});

describe("주말 원자재 기준(금요일 CME 마감)", () => {
  const utc = (s: string) => Date.parse(`${s}Z`);
  it("서머타임이면 21:00Z, 아니면 22:00Z", () => {
    expect(cmeFridayClose(kst("2026-10-23T00:00:00"))).toBe(utc("2026-10-23T21:00:00"));
    expect(cmeFridayClose(kst("2026-11-06T00:00:00"))).toBe(utc("2026-11-06T22:00:00"));
  });
  it("금요일 밤 구간이고 마감 뒤일 때만, 마감까지 끝난 마지막 15분봉 종가", () => {
    const cs: Candle[] = [
      { t: utc("2026-10-23T20:30:00"), c: 103.0 },
      { t: utc("2026-10-23T20:45:00"), c: 103.4 },
      { t: utc("2026-10-23T21:00:00"), c: 103.9 },
    ];
    const sun = kst("2026-10-25T23:30:00");
    const w = nightWindow(sun);
    const r = weekendRef(w, sun, cs, chartEnd(w, sun) - w.start);
    expect(r?.close).toBe(103.4);
    expect(r?.at).toBe(utc("2026-10-23T21:00:00"));
    expect(r!.atT).toBeGreaterThan(0);
    expect(r!.atT).toBeLessThan(1);
    // 금요일 마감 전, 평일 밤
    const fri = kst("2026-10-24T05:00:00");
    expect(weekendRef(nightWindow(fri), fri, cs, 1)).toBeNull();
    const tue = kst("2026-10-20T23:00:00");
    expect(weekendRef(nightWindow(tue), tue, cs, 1)).toBeNull();
  });
});

describe("등락률 기준 시각(국내 앱과 같게)", () => {
  const utc = (s: string) => Date.parse(`${s}Z`);
  it("미국 마감 16:00 ET: 목 20:17 KST면 수 16:00 ET(표준시 21:00Z)", () => {
    expect(lastRefTime(kst("2026-11-05T20:17:00"), REF_RULES.XYZ100)).toBe(utc("2026-11-04T21:00:00"));
  });
  it("서머타임 중이면 20:00Z, 월요일 아침이면 금요일 마감", () => {
    expect(lastRefTime(kst("2026-10-21T10:00:00"), REF_RULES.SP500)).toBe(utc("2026-10-20T20:00:00"));
    expect(lastRefTime(kst("2026-10-26T08:00:00"), REF_RULES.SP500)).toBe(utc("2026-10-23T20:00:00"));
  });
  it("마감 직후~뉴욕 18:00(다음 거래일 시작)은 전 거래일 마감 대비를 유지", () => {
    // 12/18 06:48 KST = 12/17 16:48 ET: 아직 12/16 마감 대비(하루 등락)
    expect(lastRefTime(kst("2026-12-18T06:48:00"), REF_RULES.XYZ100)).toBe(utc("2026-12-16T21:00:00"));
    // 08:00 KST = 18:00 ET부터 12/17 마감 대비
    expect(lastRefTime(kst("2026-12-18T08:00:00"), REF_RULES.XYZ100)).toBe(utc("2026-12-17T21:00:00"));
    // 원유: 정산(14:30 ET) 뒤 18:00 ET까지 그 전 정산 대비
    expect(lastRefTime(kst("2026-12-18T05:00:00"), REF_RULES.CL)).toBe(utc("2026-12-16T19:30:00"));
    expect(lastRefTime(kst("2026-12-18T08:00:00"), REF_RULES.CL)).toBe(utc("2026-12-17T19:30:00"));
    // 금요일 마감 직후 주말 표시는 금요일 마감 그대로
    expect(closeTime(kst("2026-12-19T06:30:00"), REF_RULES.XYZ100)).toBe(utc("2026-12-18T21:00:00"));
  });
  it("원유 정산 14:30 ET, 비트코인 09:00 KST", () => {
    expect(lastRefTime(kst("2026-11-05T20:17:00"), REF_RULES.CL)).toBe(utc("2026-11-04T19:30:00"));
    expect(lastRefTime(kst("2026-11-05T20:17:00"), REF_RULES.BTC)).toBe(kst("2026-11-05T09:00:00"));
    expect(lastRefTime(kst("2026-11-05T08:00:00"), REF_RULES.BTC)).toBe(kst("2026-11-04T09:00:00"));
  });
  it("기준 시각까지 끝난 마지막 15분봉 종가", () => {
    const cs: Candle[] = [
      { t: utc("2026-11-04T20:30:00"), c: 1 },
      { t: utc("2026-11-04T20:45:00"), c: 2 },
      { t: utc("2026-11-04T21:00:00"), c: 3 },
    ];
    expect(refPrice(cs, utc("2026-11-04T21:00:00"))).toBe(2);
    expect(refPrice(cs, utc("2026-11-04T20:00:00"))).toBeNull();
  });
});

describe("boardState (맨 위 카드 상태)", () => {
  const at = (s: string) => Date.parse(s);
  it("평일 밤·장중·주말을 가른다", () => {
    const tue = at("2026-11-10T20:00:00+09:00");
    expect(boardState(nightWindow(tue), tue)).toBe("night");
    const day = at("2026-11-10T10:18:00+09:00");
    expect(boardState(nightWindow(day), day)).toBe("day");
    // 금요일 밤은 토요일 06:00 야간선물 마감까지 야간, 그 뒤 월요일 09:00까지 주말
    const fri = at("2026-11-14T03:00:00+09:00"); // 토 03:00
    expect(boardState(nightWindow(fri), fri)).toBe("night");
    const sat = at("2026-11-14T07:00:00+09:00");
    expect(boardState(nightWindow(sat), sat)).toBe("weekend");
    const mon = at("2026-11-16T08:59:00+09:00");
    expect(boardState(nightWindow(mon), mon)).toBe("weekend");
    const mon9 = at("2026-11-16T09:01:00+09:00");
    expect(boardState(nightWindow(mon9), mon9)).toBe("day");
  });
  it("남은 시간·날짜 경계", () => {
    expect(untilText(at("2026-11-11T09:00:00+09:00"), at("2026-11-10T20:30:00+09:00"))).toBe("12시간 30분");
    expect(untilText(1000, 990)).toBe("곧");
    expect(dayBounds(at("2026-11-13T15:45:00+09:00"), at("2026-11-16T09:00:00+09:00")).map((b) => b.label)).toEqual(["토요일", "일요일", "월요일"]);
  });
});

describe("미국 주말에는 금요일 하루 등락(2026-11-22 나스닥 카드)", () => {
  const utc = (s: string) => Date.parse(`${s}Z`);
  // 11/19(목) 마감 26,439 → 11/20(금) 마감 25,113(−5.0%) → 일요일 무기한선물 25,539
  const cs: Candle[] = [
    { t: utc("2026-11-19T20:45:00"), c: 26439 },
    { t: utc("2026-11-19T21:00:00"), c: 26400 },
    { t: utc("2026-11-20T20:45:00"), c: 25113 },
    { t: utc("2026-11-20T21:00:00"), c: 25200 },
  ];
  it("일요일 오전(KST)에는 금요일 마감과 목요일 마감", () => {
    const now = kst("2026-11-22T10:49:00");
    expect(usWeekend(now)).toBe(true);
    expect(fridayRef(now, REF_RULES.XYZ100, cs)).toEqual({ close: 25113, prev: 26439, at: utc("2026-11-20T21:00:00") });
  });
  it("평일에는 없다(월요일 14시 KST부터 평일)", () => {
    expect(usWeekend(kst("2026-11-24T10:00:00"))).toBe(false);
    expect(usWeekend(kst("2026-11-23T14:30:00"))).toBe(false);
    expect(usWeekend(kst("2026-11-23T08:00:00"))).toBe(true);
    expect(fridayRef(kst("2026-11-20T10:00:00"), REF_RULES.XYZ100, cs)).toBeNull();
  });
});

describe("휴장일을 낀 구간(2026-12-25 성탄절 금요일: 국장·미장 모두 휴장)", () => {
  const utc = (s: string) => Date.parse(`${s}Z`);
  const sun = kst("2026-12-27T20:35:00");
  it("야간 구간은 12/24(목) 15:45 ~ 12/28(월) 09:00, 연말은 12/30(수) ~ 1/4(월)", () => {
    const w = nightWindow(sun);
    expect([w.start, w.end]).toEqual([kst("2026-12-24T15:45:00"), kst("2026-12-28T09:00:00")]);
    expect(boardState(w, sun)).toBe("weekend");
    expect(boardState(w, kst("2026-12-25T03:00:00"))).toBe("night");
    expect([kstDayName(w.start), kstDayName(w.end)]).toEqual(["목요일", "월요일"]);
    // 다음 거래일 장중에도 12/24 종가 대비
    expect(nightWindow(kst("2026-12-28T10:00:00")).start).toBe(kst("2026-12-24T15:45:00"));
    const y = nightWindow(kst("2026-12-31T10:00:00"));
    expect([y.start, y.end, y.live]).toEqual([kst("2026-12-30T15:45:00"), kst("2027-01-04T10:00:00"), true]);
    // 새해 첫 거래일은 10:00 개장: 09:30에도 아직 야간 구간
    expect(nightWindow(kst("2027-01-04T09:30:00")).live).toBe(true);
    expect(nightWindow(kst("2027-01-04T10:30:00")).live).toBe(false);
  });
  it("원/달러 기준은 1/4 10:00 개장 전까지 12/30 15:30, 스냅샷 슬롯도 10:00", () => {
    expect(fxRefTime(kst("2027-01-04T09:30:00"))).toBe(kst("2026-12-29T15:30:00"));
    expect(fxRefTime(kst("2027-01-04T10:05:00"))).toBe(kst("2026-12-30T15:30:00"));
    expect(currentFxSlot(kst("2027-01-04T09:05:00"))).toBeNull();
    expect(currentFxSlot(kst("2027-01-04T10:05:00"))?.slot).toBe("0900");
    expect(nextFxAlarm(kst("2027-01-04T08:00:00"))).toBe(kst("2027-01-04T10:00:00"));
    expect(nextFxAlarm(kst("2027-01-05T08:00:00"))).toBe(kst("2027-01-05T09:00:00"));
  });
  it("원/달러 기준도 휴장일을 건너뛴다", () => {
    expect(fxRefTime(sun)).toBe(kst("2026-12-23T15:30:00"));
    expect(fxRefTime(kst("2026-12-28T10:00:00"))).toBe(kst("2026-12-24T15:30:00"));
  });
  it("미국 지수는 조기 폐장한 12/24(13:00 ET) 마감과 12/23 마감", () => {
    const cs: Candle[] = [
      { t: utc("2026-12-23T20:45:00"), c: 27844 },
      { t: utc("2026-12-24T17:45:00"), c: 27984 },
      { t: utc("2026-12-24T20:45:00"), c: 27948 },
      { t: utc("2026-12-25T20:45:00"), c: 27883 },
    ];
    const f = fridayRef(sun, REF_RULES.XYZ100, cs);
    expect(f).toEqual({ close: 27984, prev: 27844, at: utc("2026-12-24T18:00:00") });
    expect(nyDayName(f!.at)).toBe("목요일");
    expect(closedTradeWord(sun, f!.at)).toBe("주말 거래");
    expect(closedTradeWord(kst("2026-12-25T20:00:00"), f!.at)).toBe("휴장 중 거래");
    // 월요일 장이 열리면 12/24 마감 대비
    expect(lastRefTime(kst("2026-12-28T20:00:00"), REF_RULES.XYZ100)).toBe(utc("2026-12-24T18:00:00"));
    expect(usWeekend(kst("2026-12-25T02:59:00"))).toBe(false);
    expect(usWeekend(kst("2026-12-25T03:01:00"))).toBe(true);
  });
  it("원유는 휴장 금요일 대신 12/24 마감, 외환은 휴장일에도 하루를 센다", () => {
    const w = nightWindow(sun);
    const cs: Candle[] = [{ t: utc("2026-12-24T21:45:00"), c: 80.5 }, { t: utc("2026-12-25T21:45:00"), c: 81 }];
    expect(weekendRef(w, sun, cs, chartEnd(w, sun) - w.start)).toMatchObject({ close: 80.5, at: utc("2026-12-24T22:00:00") });
    expect(lastRefTime(sun, REF_RULES.JPY)).toBe(utc("2026-12-25T22:00:00"));
  });
  it("미국만 쉬는 날(1/18 월)은 금요일 하루 등락을 이어 보인다", () => {
    expect(usWeekend(kst("2027-01-18T23:00:00"))).toBe(true);
    expect(lastRefTime(kst("2027-01-19T20:00:00"), REF_RULES.XYZ100)).toBe(utc("2027-01-15T21:00:00"));
  });
});
