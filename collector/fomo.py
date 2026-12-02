"""국장 FOMO 지수 추정(일간판)을 계산한다.

공포·탐욕 지수(collector/fear_greed.py)는 125일선·52주 위치처럼 긴 창을 봐서 반등 초입의 '며칠째 오르는데 나만 없다'는
압박을 늦게 잡는다. FOMO 지수는 짧은 창과 쏠림을 본다(2026-12-02 SK 제안을 일간판으로 줄인 것).
장중 분봉(동시간대 거래대금)은 실시간 시세 재배포 약관 문제로, 커뮤니티 버즈는 크롤링 약관 문제로 뺐다.

네 항목을 0~100으로 바꿔(지난 1년 안 백분위) 가중 합한다. 높을수록 FOMO가 강하다.

  1. 단기 추격 압박 30%: 코스피200의 5일 수익률·5일선 이격도·연속 상승일 — 세 백분위의 평균
  2. 거래대금 급증 30%: 거래대금 상위 종목 합계 ÷ 직전 20일 평균 — 방향성 게이트를 곱한다
  3. 레버리지 쏠림 25%: 레버리지 ETF 거래대금 ÷ (레버리지 + 인버스 ETF 거래대금)
  4. 급등 확산 15%: 그날 거래대금 상위 50종목 중 +3% 이상 비율, 상위 종목 중 +10% 이상 종목 수 — 두 백분위의 평균

방향성 게이트 G = clip(0.5 + 등락률/1.5% × 0.35 + (IBS − 0.5) × 0.3, 0.1, 1.0), IBS = (종가 − 저가) ÷ (고가 − 저가).
하락장에서도 거래대금은 터지므로 지수가 오르고 고가 근처에서 끝난 날만 거래대금 급증을 FOMO로 센다.
SK 제안의 20일 Z-점수 대신 1년 백분위를 쓴다 — 상승이 2~3주 이어지면 20일 창에서는 그 상태가 '평소'가 돼 점수가 다시 내려온다.
가중치는 제안 그대로이고 검증한 값이 아니다(추정).

원천: 네이버 증권 차트 일봉(코스피200 KPI200, 종목·ETF). 종목은 public/data/kr-stocks.json에서 20일 거래대금 중앙값 상위 UNIVERSE개를
고른다 — 지금 거래가 많은 종목으로 과거까지 계산하므로 과거 값에는 생존 편향이 있다. 거래대금은 종가 × 거래량으로 근사한다.
원본 시세는 저장하지 않고 점수만 남긴다.

    python collector/fomo.py --stocks public/data/kr-stocks.json --out src/data/fomo.json
"""

from __future__ import annotations

import argparse
import ast
import json
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

KST = timezone(timedelta(hours=9))
NAVER = "https://fchart.stock.naver.com/siseJson.nhn?symbol={sym}&requestType=1&startTime={a}&endTime={b}&timeframe=day"
UA = {"User-Agent": "Mozilla/5.0"}
YEAR = 252
UNIVERSE = 300
TOP = 50
# KODEX 레버리지·코스닥150레버리지 / KODEX 인버스·200선물인버스2X·코스닥150선물인버스
LEV = ["122630", "233740"]
INV = ["114800", "252670", "251340"]
W = {"streak": 0.30, "vel": 0.30, "crowd": 0.25, "skew": 0.15}

Bar = tuple[float, float, float, float, float]  # 시가, 고가, 저가, 종가, 거래량


def _get(url: str) -> str:
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read().decode("utf-8", "replace")


def naver(sym: str) -> dict[str, Bar]:
    """날짜 → (시가, 고가, 저가, 종가, 거래량)"""
    b = datetime.now(KST)
    a = b - timedelta(days=365 * 3)
    try:
        rows = ast.literal_eval(_get(NAVER.format(sym=sym, a=a.strftime("%Y%m%d"), b=b.strftime("%Y%m%d"))).strip().replace("\n", ""))
    except Exception as e:  # 한 종목 실패로 전체를 멈추지 않는다
        print("받기 실패", sym, e, file=sys.stderr)
        return {}
    out = {}
    for row in rows[1:]:
        try:
            d = str(row[0]).strip()
            o, h, lo, c, v = (float(x) for x in row[1:6])
        except (ValueError, IndexError, TypeError):
            continue
        if c > 0:
            out[f"{d[:4]}-{d[4:6]}-{d[6:8]}"] = (o, h, lo, c, v)
    return out


def pct_rank(window: list[float], v: float) -> float:
    """window 안에서 v의 백분위(0~100)"""
    if len(window) < 2:
        return 50.0
    below = sum(1 for x in window if x < v)
    same = sum(1 for x in window if x == v)
    return (below + (same - 1) / 2) / (len(window) - 1) * 100


def gate(ret_pct: float, h: float, lo: float, c: float) -> float:
    ibs = (c - lo) / (h - lo) if h > lo else 0.5
    return max(0.1, min(1.0, 0.5 + ret_pct / 1.5 * 0.35 + (ibs - 0.5) * 0.3))


def raw_features(index: dict[str, Bar], stocks: list[dict[str, Bar]], lev: list[dict[str, Bar]], inv: list[dict[str, Bar]]) -> list[dict]:
    """날짜별 원시 값. 지수 날짜를 기준으로 한다"""
    days = sorted(index)
    c = [index[d][3] for d in days]

    def value(src: dict[str, Bar], d: str) -> float:
        x = src.get(d)
        return x[3] * x[4] if x else 0.0

    def ret(src: dict[str, Bar], d: str, prev: str) -> float | None:
        x, p = src.get(d), src.get(prev)
        return x[3] / p[3] - 1 if x and p and p[3] > 0 else None

    total = [sum(value(s, d) for s in stocks) for d in days]
    out = []
    up = 0
    for i, d in enumerate(days):
        up = up + 1 if i and c[i] > c[i - 1] else 0
        if i < 20:
            continue
        prev = days[i - 1]
        o, h, lo, cl, _ = index[d]
        base = sum(total[i - 20 : i]) / 20
        lv = sum(value(s, d) for s in lev)
        iv = sum(value(s, d) for s in inv)
        today = [(value(s, d), ret(s, d, prev)) for s in stocks]
        today = [x for x in today if x[0] > 0 and x[1] is not None]
        today.sort(key=lambda x: -x[0])
        top = today[:TOP]
        out.append(
            {
                "d": d,
                "ret5": c[i] / c[i - 5] - 1,
                "disp5": c[i] / (sum(c[i - 4 : i + 1]) / 5) - 1,
                "up": up,
                "vel": total[i] / base if base > 0 else None,
                "crowd": lv / (lv + iv) if lv + iv > 0 else None,
                "top3": sum(1 for _, r in top if r >= 0.03) / len(top) if top else None,
                "surge": sum(1 for _, r in today if r >= 0.10) if today else None,
                "gate": gate((cl / c[i - 1] - 1) * 100, h, lo, cl),
            }
        )
    return out


def series(feats: list[dict]) -> list[dict]:
    """원시 값 → 지난 1년 백분위 → 점수"""
    out = []
    for i in range(len(feats)):
        if i < YEAR:
            continue

        def rank(key: str) -> float | None:
            v = feats[i][key]
            win = [f[key] for f in feats[i - YEAR + 1 : i + 1] if f[key] is not None]
            if v is None or len(win) < YEAR // 2:
                return None
            return pct_rank(win, v)

        def avg(*xs: float | None) -> float | None:
            xs2 = [x for x in xs if x is not None]
            return sum(xs2) / len(xs2) if xs2 else None

        g = feats[i]["gate"]
        parts = {
            "streak": avg(rank("ret5"), rank("disp5"), rank("up")),
            "vel": rank("vel"),
            "crowd": rank("crowd"),
            "skew": avg(rank("top3"), rank("surge")),
        }
        if any(v is None for v in parts.values()):
            continue
        score = W["streak"] * parts["streak"] + W["vel"] * g * parts["vel"] + W["crowd"] * parts["crowd"] + W["skew"] * parts["skew"]
        out.append({"d": feats[i]["d"], "score": min(100, max(0, round(score))), "gate": round(g, 2), "parts": {k: round(v) for k, v in parts.items()}})
    return out


def summary(s: list[dict]) -> dict:
    last = s[-1]
    return {
        "date": last["d"],
        "score": last["score"],
        "prev": s[-2]["score"],
        "week": s[-6]["score"],
        "month": s[-22]["score"],
        "gate": last["gate"],
        "parts": last["parts"],
        "hist": [x["score"] for x in s[-60:]],
    }


def universe(path: str, n: int = UNIVERSE) -> list[str]:
    d = json.load(open(path, encoding="utf-8"))
    i, m = d["cols"].index("code"), d["cols"].index("medValEok")
    rows = sorted(d["rows"], key=lambda r: -(r[m] or 0))
    return [r[i] for r in rows[:n]]


def build(stocks_path: str) -> dict:
    codes = universe(stocks_path)
    with ThreadPoolExecutor(8) as ex:
        bars = list(ex.map(naver, codes + LEV + INV))
    stocks, lev, inv = bars[: len(codes)], bars[len(codes) : len(codes) + len(LEV)], bars[len(codes) + len(LEV) :]
    got = sum(1 for s in stocks if s)
    if got < len(codes) * 0.9:
        raise SystemExit(f"종목 시세를 너무 적게 받았다: {got}/{len(codes)}")
    s = series(raw_features(naver("KPI200"), stocks, lev, inv))
    return {"updated": datetime.now(KST).isoformat(timespec="minutes"), "kr": summary(s)}


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--stocks", required=True)
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    data = build(a.stocks)
    with open(a.out, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
        f.write("\n")
    x = data["kr"]
    print("FOMO", x["date"], x["score"], "전일", x["prev"], "1주 전", x["week"], "게이트", x["gate"], x["parts"])
    return 0


if __name__ == "__main__":
    sys.exit(main())
