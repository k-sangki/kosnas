"""국장·미장 공포·탐욕 지수 추정(전체·반도체)을 무기한선물 일봉으로 계산한다.

CNN 공포·탐욕 지수의 생각(모멘텀·고저 위치·과열·변동성·단기 흐름)을 빌려 KosNas가 직접 계산한 추정치다.
2026-12-07부터 재료는 Hyperliquid(trade.xyz) 무기한선물의 공개 일봉 체결 기록뿐이다 — 국내 지수·종목 시세와
야후 시세는 상업적 재게시가 안 되는 원천이라 뺐다(SK 결정, 100% 무료 운영). 그래서 예전 판의 시장 폭(신고가·50일선 위 종목)·
VIX·채권 항목이 빠졌고, 기록이 짧아(국장 전체는 2026-04부터) 백분위 창이 1년보다 짧다. 기록이 쌓이면 창이 저절로 1년까지 늘어난다.

다섯 항목을 0~100으로 바꿔 평균한다(높을수록 탐욕).
  1. 모멘텀: 종가의 50일 이동평균 대비 괴리 — 쌓인 기록(최대 252거래일) 안 백분위
  2. 고저 위치: (종가 − 기간 저가) ÷ (기간 고가 − 기간 저가), 기간 = 쌓인 기록(최대 252거래일)
  3. RSI 14일(와일더)
  4. 변동성: 20일 실현 변동성 — 백분위를 뒤집음(낮을수록 탐욕)
  5. 단기 흐름: 20일 수익률 — 백분위

  국장 전체 = xyz:KR200, 국장 반도체 = 삼성전자·SK하이닉스 무기한선물 같은 비중,
  미장 전체 = xyz:SP500, 미장 반도체 = 엔비디아·마이크론·TSMC 무기한선물 같은 비중.
  무기한선물은 주말에도 거래되지만 평일 봉만 쓴다(UTC 날짜 기준). 원본 시세는 저장하지 않고 점수만 남긴다.

    python collector/fear_greed.py --out src/data/fear-greed.json
"""

from __future__ import annotations

import argparse
import json
import math
import sys
import time
import urllib.request
from datetime import datetime, timedelta, timezone

KST = timezone(timedelta(hours=9))
HL = "https://api.hyperliquid.xyz/info"
YEAR = 252
MA = 50
MIN_WIN = 60

KR_ALL = ["xyz:KR200"]
KR_SEMI = ["xyz:SMSN", "xyz:SKHX"]
US_ALL = ["xyz:SP500"]
US_SEMI = ["xyz:NVDA", "xyz:MU", "xyz:TSM"]


def hl_daily(coin: str) -> dict[str, float]:
    """날짜(UTC) → 종가, 평일 봉만"""
    body = json.dumps({"type": "candleSnapshot", "req": {"coin": coin, "interval": "1d", "startTime": 0, "endTime": int(time.time() * 1000) + 86_400_000}}).encode()
    last: Exception | None = None
    for _ in range(3):
        try:
            req = urllib.request.Request(HL, data=body, headers={"Content-Type": "application/json"})
            with urllib.request.urlopen(req, timeout=60) as r:
                rows = json.loads(r.read())
            break
        except Exception as e:  # noqa: BLE001
            last = e
            time.sleep(2)
    else:
        raise RuntimeError(f"{coin} 일봉을 받지 못했다: {last}")
    out = {}
    for row in rows:
        d = datetime.fromtimestamp(row["t"] / 1000, timezone.utc)
        c = float(row["c"])
        if d.weekday() < 5 and c > 0:
            out[d.strftime("%Y-%m-%d")] = c
    if not out:
        raise RuntimeError(f"{coin} 일봉이 비어 있다")
    return out


def basket(prices: list[dict[str, float]]) -> dict[str, float]:
    """같은 비중 바구니: 모두 값이 있는 날짜끼리 일간 수익률을 평균해 100에서 잇는다"""
    if len(prices) == 1:
        return prices[0]
    days = sorted(set.intersection(*(set(p) for p in prices)))
    out: dict[str, float] = {}
    v = 100.0
    for i, d in enumerate(days):
        if i:
            v *= 1 + sum(p[d] / p[days[i - 1]] - 1 for p in prices) / len(prices)
        out[d] = v
    return out


def pct_rank(window: list[float], v: float) -> float:
    """window 안에서 v의 백분위(0~100)"""
    if len(window) < 2:
        return 50.0
    below = sum(1 for x in window if x < v)
    same = sum(1 for x in window if x == v)
    return (below + (same - 1) / 2) / (len(window) - 1) * 100


def rsi(c: list[float], n: int = 14) -> list[float | None]:
    out: list[float | None] = [None] * len(c)
    if len(c) <= n:
        return out
    g = [max(c[i] - c[i - 1], 0) for i in range(1, len(c))]
    l = [max(c[i - 1] - c[i], 0) for i in range(1, len(c))]
    ag, al = sum(g[:n]) / n, sum(l[:n]) / n
    for i in range(n, len(c)):
        if i > n:
            ag = (ag * (n - 1) + g[i - 1]) / n
            al = (al * (n - 1) + l[i - 1]) / n
        out[i] = 100.0 if al == 0 else 100 - 100 / (1 + ag / al)
    return out


def series(price: dict[str, float]) -> list[dict]:
    """날짜별 점수와 항목"""
    days = sorted(price)
    c = [price[d] for d in days]
    mom: list[float | None] = [None] * len(c)
    rv: list[float | None] = [None] * len(c)
    r20: list[float | None] = [None] * len(c)
    for i in range(len(c)):
        if i >= MA - 1:
            mom[i] = c[i] / (sum(c[i - MA + 1 : i + 1]) / MA) - 1
        if i >= 20:
            r = [math.log(c[k] / c[k - 1]) for k in range(i - 19, i + 1)]
            m = sum(r) / 20
            rv[i] = math.sqrt(sum((x - m) ** 2 for x in r) / 19)
            r20[i] = c[i] / c[i - 20] - 1
    rs = rsi(c)
    out = []
    for i in range(len(c)):

        def rank(arr: list, invert: bool = False) -> float | None:
            win = [x for x in arr[max(0, i - YEAR + 1) : i + 1] if x is not None]
            if arr[i] is None or len(win) < MIN_WIN:
                return None
            p = pct_rank(win, arr[i])
            return 100 - p if invert else p

        if i < MIN_WIN - 1:
            continue
        span = c[max(0, i - YEAR + 1) : i + 1]
        hi, lo = max(span), min(span)
        parts = {
            "momentum": rank(mom),
            "strength": (c[i] - lo) / (hi - lo) * 100 if hi > lo else 50.0,
            "rsi": rs[i],
            "volatility": rank(rv, invert=True),
            "safe": rank(r20),
        }
        if any(v is None for v in parts.values()):
            continue
        score = min(100, max(0, round(sum(parts.values()) / len(parts))))
        out.append({"d": days[i], "score": score, "parts": {k: round(v) for k, v in parts.items()}})
    if len(out) < 22:
        raise RuntimeError(f"점수가 {len(out)}일치뿐이다(22일 이상 필요)")
    return out


def us_live(date: str) -> bool:
    """미국 정규장(평일 09:30~16:00 뉴욕) 중이고 마지막 봉이 오늘 봉이면 장중 값"""
    from zoneinfo import ZoneInfo

    now = datetime.now(ZoneInfo("America/New_York"))
    hm = now.hour * 60 + now.minute
    return now.weekday() < 5 and 570 <= hm < 960 and date == now.strftime("%Y-%m-%d")


def summary(s: list[dict], live: bool = False) -> dict:
    last = s[-1]
    return {
        "date": last["d"],
        # 장중(아직 마감 전) 값인지
        "live": live and us_live(last["d"]),
        "score": last["score"],
        "prev": s[-2]["score"],
        "week": s[-6]["score"],
        "month": s[-22]["score"],
        "parts": last["parts"],
        # 최근 60거래일 점수(작은 추이용)
        "hist": [x["score"] for x in s[-60:]],
    }


def gauge(coins: list[str], live: bool = False) -> dict:
    return summary(series(basket([hl_daily(c) for c in coins])), live=live)


def build() -> dict:
    return {
        "updated": datetime.now(KST).isoformat(timespec="minutes"),
        "kr": {"all": gauge(KR_ALL), "semi": gauge(KR_SEMI)},
        "us": {"all": gauge(US_ALL, live=True), "semi": gauge(US_SEMI, live=True)},
    }


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    data = build()
    with open(a.out, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
        f.write("\n")
    for m in ("kr", "us"):
        for k in ("all", "semi"):
            x = data[m][k]
            print(m, k, x["date"], x["score"], "전일", x["prev"], "1주 전", x["week"], x["parts"])
    return 0


if __name__ == "__main__":
    sys.exit(main())
