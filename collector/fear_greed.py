"""국장·미장 공포·탐욕 지수 추정(전체·반도체)을 일봉으로 계산한다.

CNN 공포·탐욕 지수의 생각(모멘텀·52주 위치·변동성·안전자산 대비)을 빌려 KosNas가 직접 계산한 추정치다.
CNN 값을 가져오지 않는다. 반도체 둘은 아래 다섯 항목을 0~100으로 바꿔 평균한다(높을수록 탐욕).
미장 전체(us_all_series)와 국장 전체(kr_all_series)는 종목 폭을 넣은 따로 짠 항목을 쓴다(각 함수 설명).

  1. 모멘텀: 종가의 125일 이동평균 대비 괴리 — 지난 1년(252거래일) 안 백분위
  2. 52주 위치: (종가 − 52주 저가) ÷ (52주 고가 − 52주 저가)
  3. RSI 14일(와일더)
  4. 변동성: 20일 실현 변동성 — 지난 1년 안 백분위를 뒤집음(낮을수록 탐욕)
  5. 안전자산 대비: 20일 수익률 − 국채 ETF 20일 수익률 — 지난 1년 안 백분위

원천: 국장은 네이버 증권 차트 일봉(코스피200 KPI200, TIGER 반도체TOP10 396500, KOSEF 국고채10년 148070),
미장은 야후 파이낸스 차트(S&P 500 ^GSPC, VIX ^VIX, iShares 반도체 SOXX, 미국 국채 7~10년 IEF).
원본 시세는 저장하지 않고 점수만 남긴다.

미장 전체(2026-12-06 다시 짬): 1년 백분위·S&P 500 지수만 보던 예전 판(시장 폭 두 항목 더하고 −13.7)은 12/4 CNN 40 대 우리 24로
갈렸다 — 지수는 대형주 몇 개에 끌려 빠졌는데 S&P 500 종목의 64%가 50일선 위였다(CNN은 종목 폭을 본다).
그래서 CNN의 일곱 항목 짜임을 공개 일봉으로 옮겼다(us_all_series). 2023-12~2025-09로 평균만 맞추고(−1.1)
안 쓴 2025-09~2026-12에서 CNN과 평균절대차 8.6 → 7.9점, 같은 구간 53 → 60%, 최근 석 달 5.5 → 4.9점.
CNN 공개 과거 값은 비교에만 썼고 저장·표시하지 않는다.

국장 전체(2026-12-06): 같은 생각으로 코스피 시가총액 상위 200종목의 신고가 − 신저가·50일선 위 비율을 넣고 2년 백분위로 바꿨다.
12/4에 지수는 삼성전자·SK하이닉스가 받쳤지만 상위 200종목의 28%만 50일선 위였다 — 예전 판 35 → 새 판 28.
맞대 볼 공식 지수가 없어 보정은 하지 않는다. 반도체 둘은 2년 창으로 바꿔도 1~4점 차이라 그대로 둔다.

장중 갱신(2026-12-01): CNN 지수는 미국 장중에 실시간으로 움직이는데 우리는 마감 뒤(07:20 KST)에만 계산해
월요일 장중 CNN 31 대 우리 금요일 마감 21처럼 달라 보였다(같은 금요일 마감끼리는 CNN 25 대 21).
그래서 미국 장중에도 한 시간마다 다시 계산하고(야후 일봉의 오늘 진행 중 봉), 장중 값이면 live로 표시한다.

    python collector/fear_greed.py --out src/data/fear-greed.json
"""

from __future__ import annotations

import argparse
import ast
import json
import math
import sys
import urllib.request
from datetime import datetime, timedelta, timezone

KST = timezone(timedelta(hours=9))
NAVER = "https://fchart.stock.naver.com/siseJson.nhn?symbol={sym}&requestType=1&startTime={a}&endTime={b}&timeframe=day"
YAHOO = "https://query1.finance.yahoo.com/v8/finance/chart/{sym}?range={rng}&interval=1d"
UA = {"User-Agent": "Mozilla/5.0"}
YEAR = 252
# 미장 전체(CNN과 같은 짜임의 일곱 항목 평균)에 더하는 값 — 2023-12~2025-09 CNN과 맞춤
US_ALL_SHIFT = -1.1
# 미장·국장 전체의 백분위 창(2년). 1년이면 오른 장이 1년 이어진 뒤 조금만 빠져도 공포로 치우쳤다
US_WIN = 504


def _get(url: str) -> str:
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read().decode("utf-8", "replace")


def naver(sym: str, years: int = 3) -> dict[str, float]:
    """날짜 → 종가"""
    b = datetime.now(KST)
    a = b - timedelta(days=365 * years)
    rows = ast.literal_eval(_get(NAVER.format(sym=sym, a=a.strftime("%Y%m%d"), b=b.strftime("%Y%m%d"))).strip().replace("\n", ""))
    out = {}
    for row in rows[1:]:
        try:
            d, c = str(row[0]).strip(), float(row[4])
        except (ValueError, IndexError, TypeError):
            continue
        if c > 0:
            out[f"{d[:4]}-{d[4:6]}-{d[6:8]}"] = c
    return out


def yahoo(sym: str, rng: str = "3y") -> dict[str, float]:
    j = json.loads(_get(YAHOO.format(sym=urllib.request.quote(sym), rng=rng)))
    r = j["chart"]["result"][0]
    tz = timezone(timedelta(seconds=r["meta"].get("gmtoffset", 0)))
    out = {}
    for t, c in zip(r["timestamp"], r["indicators"]["quote"][0]["close"]):
        if c:
            out[datetime.fromtimestamp(t, tz).strftime("%Y-%m-%d")] = float(c)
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


def series(price: dict[str, float], bond: dict[str, float], vol: dict[str, float] | None, breadth: dict[str, dict] | None = None, shift: float = 0.0) -> list[dict]:
    """날짜별 점수와 항목. 채권·VIX는 그 날짜까지의 마지막 값을 쓴다"""
    days = sorted(price)
    c = [price[d] for d in days]
    bd = sorted(bond)

    def asof(src: dict[str, float], keys: list[str], d: str) -> float | None:
        lo, hi = 0, len(keys)
        while lo < hi:
            m = (lo + hi) // 2
            if keys[m] <= d:
                lo = m + 1
            else:
                hi = m
        return src[keys[lo - 1]] if lo else None

    b = [asof(bond, bd, d) for d in days]
    vk = sorted(vol) if vol else []
    mom = [None] * len(c)
    rv = [None] * len(c)
    safe = [None] * len(c)
    for i in range(len(c)):
        if i >= 124:
            mom[i] = c[i] / (sum(c[i - 124 : i + 1]) / 125) - 1
        if vol:
            rv[i] = asof(vol, vk, days[i])
        elif i >= 20:
            r = [math.log(c[k] / c[k - 1]) for k in range(i - 19, i + 1)]
            m = sum(r) / 20
            rv[i] = math.sqrt(sum((x - m) ** 2 for x in r) / 19) * math.sqrt(YEAR)
        if i >= 20 and b[i] and b[i - 20]:
            safe[i] = (c[i] / c[i - 20] - 1) - (b[i] / b[i - 20] - 1)
    rs = rsi(c)
    out = []
    for i in range(len(c)):
        if i < YEAR + 125:
            continue

        def rank(arr: list, invert: bool = False) -> float | None:
            win = [x for x in arr[i - YEAR + 1 : i + 1] if x is not None]
            if arr[i] is None or len(win) < YEAR // 2:
                return None
            p = pct_rank(win, arr[i])
            return 100 - p if invert else p

        hi, lo = max(c[i - YEAR + 1 : i + 1]), min(c[i - YEAR + 1 : i + 1])
        parts = {
            "momentum": rank(mom),
            "high52": (c[i] - lo) / (hi - lo) * 100 if hi > lo else 50.0,
            "rsi": rs[i],
            "volatility": rank(rv, invert=True),
            "safe": rank(safe),
        }
        if breadth is not None:
            bp = breadth.get(days[i])
            if bp is None:
                continue
            parts["breadth20"] = bp["parts"]["safe"]
            parts["breadth125"] = bp["parts"]["momentum"]
        vals = [v for v in parts.values() if v is not None]
        if len(vals) < 4:
            continue
        score = min(100, max(0, round(shift + sum(vals) / len(vals))))
        out.append({"d": days[i], "score": score, "parts": {k: (round(v) if v is not None else None) for k, v in parts.items()}})
    return out


def _pct_series(arr: list, win: int) -> list[float | None]:
    out: list[float | None] = []
    for i, v in enumerate(arr):
        w = [x for x in arr[max(0, i - win + 1) : i + 1] if x is not None]
        out.append(pct_rank(w, v) if v is not None and i >= win - 1 and len(w) >= win // 2 else None)
    return out


def _fetch_all(fn, syms: list[str], need: int, what: str) -> list[dict[str, float]]:
    from concurrent.futures import ThreadPoolExecutor

    def get(sym: str):
        for _ in range(3):
            try:
                return fn(sym)
            except Exception:
                continue
        return None

    with ThreadPoolExecutor(8) as ex:
        got = [g for g in ex.map(get, syms) if g]
    if len(got) < need:
        raise RuntimeError(f"{what} 종목 시세를 {len(got)}개만 받았다")
    return got


def sp500_breadth(days: list[str]) -> tuple[list[float | None], list[float | None]]:
    """S&P 500 구성 종목으로 (52주 신고가 − 신저가 종목 비율 %, 50일선 위 종목 비율 %)을 날짜별로.
    CNN의 '주가 강도'(NYSE 신고가 − 신저가)와 '주가 폭'을 대신한다"""
    uni = json.load(open("src/data/us-universe.json", encoding="utf-8"))
    syms = [x["symbol"].replace(".", "-") for x in uni["stocks"] if "SP500" in x["indexes"]]
    return breadth(days, _fetch_all(lambda s: yahoo(s, "5y"), syms, 400, "S&P 500"), 300)


def kr_breadth(days: list[str], stocks_path: str) -> tuple[list[float | None], list[float | None]]:
    """코스피 시가총액 상위 200종목(코스피200 대신 — 지금 기준 목록)으로 같은 두 값"""
    d = json.load(open(stocks_path, encoding="utf-8"))
    c = d["cols"]
    rows = [r for r in d["rows"] if r[c.index("market")] == "KOSPI"]
    rows.sort(key=lambda r: -(r[c.index("capEok")] or 0))
    syms = [r[c.index("code")] for r in rows[:200]]
    return breadth(days, _fetch_all(lambda s: naver(s, 5), syms, 160, "코스피 상위"), 120)


def breadth(days: list[str], got: list[dict[str, float]], min_n: int) -> tuple[list[float | None], list[float | None]]:
    from collections import deque

    pos = {d: i for i, d in enumerate(days)}
    n = len(days)
    hi, lo, v52, ab, v50 = ([0] * n for _ in range(5))
    for m in got:
        ds = sorted(m)
        c = [m[d] for d in ds]
        qmax: deque = deque()
        qmin: deque = deque()
        run = 0.0
        for k in range(len(c)):
            run += c[k]
            if k >= 50:
                run -= c[k - 50]
            i = pos.get(ds[k])
            if k >= 251 and i is not None:
                # 앞 251거래일(오늘 제외)의 최고·최저
                v52[i] += 1
                if c[k] >= c[qmax[0]]:
                    hi[i] += 1
                if c[k] <= c[qmin[0]]:
                    lo[i] += 1
            if k >= 49 and i is not None:
                v50[i] += 1
                if c[k] > run / 50:
                    ab[i] += 1
            # 다음 날을 위해 오늘을 창에 넣고 251일 넘은 것을 뺀다
            while qmax and c[qmax[-1]] <= c[k]:
                qmax.pop()
            qmax.append(k)
            while qmin and c[qmin[-1]] >= c[k]:
                qmin.pop()
            qmin.append(k)
            while qmax[0] <= k - 251:
                qmax.popleft()
            while qmin[0] <= k - 251:
                qmin.popleft()
    hl = [(hi[i] - lo[i]) / v52[i] * 100 if v52[i] > min_n else None for i in range(n)]
    a50 = [ab[i] / v50[i] * 100 if v50[i] > min_n else None for i in range(n)]
    return hl, a50


def us_all_series() -> list[dict]:
    """미장 전체: CNN 공포·탐욕 지수의 일곱 항목을 공개 일봉으로 최대한 같은 짜임으로 옮긴 추정.
    ① 모멘텀 S&P 500의 125일선 괴리 ② 주가 강도 S&P 500 종목 52주 신고가 − 신저가 비율 ③ 주가 폭 50일선 위 종목 비율
    ④ 변동성 VIX의 50일 평균 대비(뒤집음) ⑤ 안전자산 S&P 500 − 미국 국채(IEF) 20일 수익률 ⑥ 정크본드 하이일드(HYG) − IEF 20일 수익률
    ⑦ RSI 14일(CNN의 풋/콜 비율 자리 — 풋/콜 자료가 없어 단기 과열·과매도로 대신).
    ①~⑥은 지난 2년 안 백분위, 평균에 US_ALL_SHIFT를 더한다"""
    spx = yahoo("^GSPC", "5y")
    days = sorted(spx)
    c = [spx[d] for d in days]

    def al(m: dict[str, float]) -> list[float | None]:
        ks = sorted(m)
        out, j, last = [], 0, None
        for d in days:
            while j < len(ks) and ks[j] <= d:
                last = m[ks[j]]
                j += 1
            out.append(last)
        return out

    vix, ief, hyg = al(yahoo("^VIX", "5y")), al(yahoo("IEF", "5y")), al(yahoo("HYG", "5y"))
    n = len(days)

    def ret(a, i, k=20):
        return a[i] / a[i - k] - 1 if i >= k and a[i] and a[i - k] else None

    raw = {
        "momentum": [c[i] / (sum(c[i - 124 : i + 1]) / 125) - 1 if i >= 124 else None for i in range(n)],
        "volatility": [-(vix[i] / (sum(vix[i - 49 : i + 1]) / 50) - 1) if i >= 49 and all(vix[i - 49 : i + 1]) else None for i in range(n)],
        "safe": [ret(c, i) - ret(ief, i) if ret(c, i) is not None and ret(ief, i) is not None else None for i in range(n)],
        "junk": [ret(hyg, i) - ret(ief, i) if ret(hyg, i) is not None and ret(ief, i) is not None else None for i in range(n)],
    }
    raw["strength"], raw["breadth"] = sp500_breadth(days)
    P = {k: _pct_series(v, US_WIN) for k, v in raw.items()}
    P["rsi"] = rsi(c)
    order = ["momentum", "strength", "breadth", "volatility", "safe", "junk", "rsi"]
    out = []
    for i, d in enumerate(days):
        parts = {k: P[k][i] for k in order}
        if any(v is None for v in parts.values()):
            continue
        score = min(100, max(0, round(US_ALL_SHIFT + sum(parts.values()) / len(parts))))
        out.append({"d": d, "score": score, "parts": {k: round(v) for k, v in parts.items()}})
    return out


def kr_all_series(stocks_path: str) -> list[dict]:
    """국장 전체(2026-12-06): 코스피200에 미장 전체와 같은 종목 폭 두 항목을 더한 여섯 항목.
    ① 125일선 괴리 ② 상위 200종목 52주 신고가 − 신저가 비율 ③ 50일선 위 종목 비율 ④ 20일 실현 변동성(뒤집음)
    ⑤ 코스피200 − 국고채 ETF 20일 수익률 ⑥ RSI 14일. ①~⑤는 지난 2년 안 백분위. 보정 없음(맞대 볼 공식 지수가 없다)"""
    k = naver("KPI200", 5)
    days = sorted(k)
    c = [k[d] for d in days]
    bm = naver("148070", 5)
    bk = sorted(bm)
    b, j, last = [], 0, None
    for d in days:
        while j < len(bk) and bk[j] <= d:
            last = bm[bk[j]]
            j += 1
        b.append(last)
    n = len(days)

    def vol(i):
        if i < 20:
            return None
        r = [math.log(c[t] / c[t - 1]) for t in range(i - 19, i + 1)]
        m = sum(r) / 20
        return -math.sqrt(sum((x - m) ** 2 for x in r) / 19)

    raw = {
        "momentum": [c[i] / (sum(c[i - 124 : i + 1]) / 125) - 1 if i >= 124 else None for i in range(n)],
        "volatility": [vol(i) for i in range(n)],
        "safe": [(c[i] / c[i - 20] - 1) - (b[i] / b[i - 20] - 1) if i >= 20 and b[i] and b[i - 20] else None for i in range(n)],
    }
    raw["strength"], raw["breadth"] = kr_breadth(days, stocks_path)
    P = {k2: _pct_series(v, US_WIN) for k2, v in raw.items()}
    P["rsi"] = rsi(c)
    order = ["momentum", "strength", "breadth", "volatility", "safe", "rsi"]
    out = []
    for i, d in enumerate(days):
        parts = {k2: P[k2][i] for k2 in order}
        if any(v is None for v in parts.values()):
            continue
        out.append({"d": d, "score": min(100, max(0, round(sum(parts.values()) / len(parts)))), "parts": {k2: round(v) for k2, v in parts.items()}})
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


def build(stocks_path: str = "public/data/kr-stocks.json") -> dict:
    kr_bond = naver("148070")
    us_bond = yahoo("IEF")
    return {
        "updated": datetime.now(KST).isoformat(timespec="minutes"),
        "kr": {
            "all": summary(kr_all_series(stocks_path)),
            "semi": summary(series(naver("396500"), kr_bond, None)),
        },
        "us": {
            "all": summary(us_all_series(), live=True),
            "semi": summary(series(yahoo("SOXX"), us_bond, None), live=True),
        },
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
