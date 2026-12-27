"""섹터별 소속 종목과 분기 실적(src/data/kr-sector-earnings.json). 섹터 페이지가 쓴다.

분류는 taxonomy.py, 숫자는 모두 DART 분기 실적이다(시세는 쓰지 않는다).
파일이 커서 분기는 [분기, 매출, 영업이익, 순이익, 전년 매출, 전년 영업이익] 배열로 줄여 싣는다.
"""

import argparse
import datetime as dt
import json
from pathlib import Path

from sector_leaders import LEADERS
from taxonomy import SECTORS
from themes import load_reports, quarters

KEYS = ("p", "rev", "op", "net", "rev0", "op0")


def build(stocks: dict, industries: list[dict], reports: dict[str, dict]) -> dict:
    i = {c: k for k, c in enumerate(stocks["cols"])}
    iid = {(x["sector"], x["name"]): x["id"] for x in industries}
    by: dict[str, list[dict]] = {}
    last = ""
    for r in stocks["rows"]:
        sid = r[i["sector"]]
        if not sid or sid == "etc":
            continue
        q = [[x[k] for k in KEYS] for x in quarters(reports.get(r[i["code"]], {}))]
        if q:
            last = max(last, q[-1][0])
        by.setdefault(sid, []).append(
            {"c": r[i["code"]], "n": r[i["name"]], "m": r[i["market"]], "i": iid.get((sid, r[i["industry"]])), "q": q}
        )
    out = []
    for sid, name, intro in SECTORS:
        items = by.get(sid)
        if not items:
            continue
        # 가장 최근 분기를 낸 회사끼리 영업이익 큰 순, 아직 안 낸 회사는 뒤로
        items.sort(key=lambda s: -s["q"][-1][2] if s["q"] and s["q"][-1][0] == last and s["q"][-1][2] is not None else float("inf"))
        have = {s["i"] for s in items}
        out.append({
            "id": sid,
            "name": name,
            "intro": intro,
            "industries": [{"id": x["id"], "name": x["name"]} for x in industries if x["id"] in have],
            "leaders": [[c, why] for c, why in LEADERS.get(sid, []) if any(s["c"] == c for s in items)],
            "stocks": items,
        })
    return {"period": last, "sectors": out}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--stocks", required=True, help="종목 이름·시장·분류를 읽을 곳(kr-stocks.json)")
    ap.add_argument("--sectors", required=True, help="산업 목록을 읽을 곳(kr-sectors.json)")
    ap.add_argument("--state", required=True, help="DART 분기 실적이 있는 곳(data 브랜치)")
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    data = build(json.loads(Path(a.stocks).read_text()), json.loads(Path(a.sectors).read_text())["industries"], load_reports(Path(a.state)))
    if not data["period"]:
        raise SystemExit("DART 분기 실적이 없어 섹터 실적 자료를 쓰지 않습니다")
    out = Path(a.out)
    old = json.loads(out.read_text()) if out.exists() else {}
    today = dt.datetime.now(dt.timezone(dt.timedelta(hours=9))).date().isoformat()
    # updated는 실적이 실제로 바뀐 날(사이트맵 lastmod). 그대로면 파일도 그대로 둔다
    same = {k: v for k, v in old.items() if k != "updated"} == data
    data = {"updated": old["updated"] if same else today, **data}
    out.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n")
    print(data["period"], {s["id"]: len(s["stocks"]) for s in data["sectors"]})


if __name__ == "__main__":
    main()
