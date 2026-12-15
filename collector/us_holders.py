"""미국 종목별 기관 보유 현황: SEC가 분기마다 내는 '13F 자료 묶음'에서 종목마다 어떤 기관이 얼마나 가졌는지 거꾸로 찾는다.

    python collector/us_holders.py --out src/data/us-holders.json --stocks src/data/us-stocks.json --tickers src/data/cusip-tickers.json

- 운용자산 1억 달러가 넘는 미국 기관은 분기가 끝나고 45일 안에 13F-HR로 미국 상장 주식 보유를 신고한다.
  SEC는 석 달치 신고를 모은 자료 묶음(Form 13F data sets, zip)을 공개한다. 미국 정부 공개 자료다.
- 묶음 안에서 가장 많은 보고서가 가리키는 기준일(대개 직전 분기 말)을 쓴다. 기관마다 원본 13F-HR,
  다시 낸 보고서(13F-HR/A RESTATEMENT)가 있으면 그것, 추가 보고(NEW HOLDINGS)는 더한다. 풋·콜 옵션은 뺀다.
- 13F에는 종목 기호가 없고 CUSIP만 있다. 기호는 유명 투자자 수집기가 쌓아 둔 --tickers(CUSIP → 기호)로 찾는다.
- 몇몇 기관은 금액을 천 달러 단위로 잘못 적는다. 종목마다 주당 금액 중앙값에서 20배 넘게 벗어난 줄은 금액을
  주식 수 × 중앙값으로 고친다(그 기관 포트폴리오 안의 비중은 같은 단위끼리라 고치지 않는다).
- 회사 지분율 = 보유 주식 수 ÷ SEC 공시 상장주식수(dei:EntityCommonStockSharesOutstanding). 클래스가 여럿이거나
  예탁증서(us-stocks.json의 adr — 예탁증서 1주가 원주 여러 주일 수 있다)는 비워 둔다.
- 같은 묶음이면 다시 만들지 않는다(--force로 강제). 매주 돈다(.github/workflows/collect-us-holders.yml).
"""

import argparse
import csv
import datetime as dt
import io
import json
import os
import re
import statistics
import sys
import tempfile
import time
import urllib.request
import zipfile

UA = "KosNas contact@kosnas.com"
DATASETS = "https://www.sec.gov/data-research/sec-markets-data/form-13f-data-sets"
SEC = "https://www.sec.gov"
COMPANY_TICKERS = "https://www.sec.gov/files/company_tickers.json"
SHARES_OUT = "https://data.sec.gov/api/xbrl/companyconcept/CIK{:010d}/dei/EntityCommonStockSharesOutstanding.json"

TOP = 20  # 종목마다 싣는 기관 수(보유 금액 순)
BAD_PRICE = 20  # 주당 금액이 중앙값에서 이만큼 배 넘게 벗어나면 단위 오류로 본다

csv.field_size_limit(1 << 30)


def get(url, tries=4):
    for k in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=300) as r:
                return r.read()
        except Exception as e:  # noqa: BLE001 — 잠깐 막히면 쉬었다 다시
            if k == tries - 1 or "404" in str(e):
                raise
            print(f"  다시 시도({e})", file=sys.stderr)
            time.sleep(5 * (k + 1))


def latest_dataset():
    """가장 최근 자료 묶음 주소"""
    html = get(DATASETS).decode("utf-8", "replace")
    links = re.findall(r'href="([^"]*form13f\.zip)"', html)
    if not links:
        raise SystemExit("13F 자료 묶음 주소를 찾지 못했습니다")
    return links[0] if links[0].startswith("http") else SEC + links[0]


def ymd(s):
    """'30-SEP-2026' → '2026-09-30'"""
    return dt.datetime.strptime(s.strip().title(), "%d-%b-%Y").date().isoformat()


def rows(z, name):
    with z.open(name) as f:
        yield from csv.DictReader(io.TextIOWrapper(f, encoding="utf-8", errors="replace", newline=""), delimiter="\t")


def pick_filings(subs, covers):
    """기준일, {보고서 번호: (CIK, 원본/다시 냄/추가)}. CIK마다 원본(또는 다시 낸 보고서) 하나 + 추가 보고"""
    periods = {}
    for s in subs:
        if s["SUBMISSIONTYPE"] == "13F-HR":
            periods[s["PERIODOFREPORT"]] = periods.get(s["PERIODOFREPORT"], 0) + 1
    period = max(periods, key=periods.get)
    base, extra = {}, []
    for s in subs:
        if s["PERIODOFREPORT"] != period or s["SUBMISSIONTYPE"] not in ("13F-HR", "13F-HR/A"):
            continue
        acc, cik, filed = s["ACCESSION_NUMBER"], s["CIK"], ymd(s["FILING_DATE"])
        kind = (covers.get(acc) or {}).get("AMENDMENTTYPE", "").strip().upper()
        if s["SUBMISSIONTYPE"] == "13F-HR/A" and kind.startswith("NEW"):
            extra.append((cik, acc))
            continue
        if s["SUBMISSIONTYPE"] == "13F-HR/A" and not kind.startswith("RESTATEMENT"):
            continue
        if cik not in base or filed >= base[cik][1]:
            base[cik] = (acc, filed)
    chosen = {acc: cik for cik, (acc, _) in base.items()}
    chosen.update({acc: cik for cik, acc in extra if cik in base})
    return ymd(period), chosen


def collect(zip_path, cusip_ticker):
    """기준일, 종목별 [기관 줄], 기관별 포트폴리오 합계, 기관 이름"""
    z = zipfile.ZipFile(zip_path)
    covers = {r["ACCESSION_NUMBER"]: r for r in rows(z, "COVERPAGE.tsv")}
    period, chosen = pick_filings(list(rows(z, "SUBMISSION.tsv")), covers)
    names = {}
    for acc, cik in chosen.items():
        n = (covers.get(acc) or {}).get("FILINGMANAGER_NAME", "").strip()
        if n and (cik not in names or covers[acc].get("AMENDMENTTYPE", "") == ""):
            names[cik] = n
    totals, hits = {}, {}
    for r in rows(z, "INFOTABLE.tsv"):
        cik = chosen.get(r["ACCESSION_NUMBER"])
        if not cik or r["PUTCALL"].strip():
            continue
        try:
            value = float(r["VALUE"] or 0)
            shares = float(r["SSHPRNAMT"] or 0)
        except ValueError:
            continue
        totals[cik] = totals.get(cik, 0) + value
        t = cusip_ticker.get(r["CUSIP"].strip().upper())
        if t and r["SSHPRNAMTTYPE"].strip().upper() == "SH" and shares > 0:
            h = hits.setdefault(t, {}).setdefault(cik, [0.0, 0.0, []])
            h[0] += value
            h[1] += shares
            h[2].append((value, shares))
    return period, hits, totals, names


def fix_units(holders):
    """천 달러 단위로 잘못 적은 줄의 금액을 고친다. [CIK, 금액(원래), 고친 금액, 주식 수]"""
    prices = [v / s for h in holders.values() for v, s in h[2] if v > 0 and s > 0]
    mid = statistics.median(prices) if prices else 0
    out = []
    for cik, (value, shares, parts) in holders.items():
        fixed = 0.0
        for v, s in parts:
            p = v / s if s else 0
            fixed += s * mid if mid and (p <= 0 or p > mid * BAD_PRICE or p < mid / BAD_PRICE) else v
        out.append((cik, value, fixed, shares))
    return out, mid


def shares_outstanding(tickers):
    """기호 → (상장주식수, 기준일). 클래스가 여럿이라 한 값으로 정할 수 없으면 뺀다"""
    try:
        m = {v["ticker"].upper(): v["cik_str"] for v in json.loads(get(COMPANY_TICKERS)).values()}
    except Exception as e:  # noqa: BLE001
        print(f"  상장주식수 생략({e})", file=sys.stderr)
        return {}
    out = {}
    for t in tickers:
        cik = m.get(t)
        if not cik:
            continue
        time.sleep(0.15)
        try:
            units = json.loads(get(SHARES_OUT.format(cik), tries=2))["units"]["shares"]
        except Exception:  # noqa: BLE001 — 예탁증서(외국 회사)는 자료가 없다
            continue
        last = max(u["end"] for u in units)
        vals = {u["val"] for u in units if u["end"] == last}
        if len(vals) == 1:
            out[t] = (vals.pop(), last)
    return out


def build(period, hits, totals, names, stocks, outstanding):
    out = {}
    for s in stocks:
        t = s["ticker"]
        holders = hits.get(t)
        if not holders:
            continue
        rows_, price = fix_units(holders)
        rows_.sort(key=lambda r: -r[2])
        so = outstanding.get(t)
        total_shares = sum(r[3] for r in rows_)

        def pct(sh):
            return round(sh / so[0] * 100, 2) if so else None

        out[t] = {
            "holders": len(rows_),
            "value": round(sum(r[2] for r in rows_)),
            "shares": round(total_shares),
            "pct": pct(total_shares),
            "price": round(price, 2),
            "shares_out": so[0] if so else None,
            "shares_out_at": so[1] if so else None,
            "top": [
                {
                    "cik": int(cik),
                    "name": names.get(cik, ""),
                    "value": round(fixed),
                    "shares": round(sh),
                    "weight": round(raw / totals[cik] * 100, 2) if totals.get(cik) else None,
                    "pct": pct(sh),
                }
                for cik, raw, fixed, sh in rows_[:TOP]
            ],
        }
    return {"period": period, "stocks": out}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True)
    ap.add_argument("--stocks", required=True)
    ap.add_argument("--tickers", required=True)
    ap.add_argument("--zip", help="이미 받은 자료 묶음(시험용)")
    ap.add_argument("--force", action="store_true")
    a = ap.parse_args()
    stocks = json.load(open(a.stocks, encoding="utf-8"))
    old = json.load(open(a.out, encoding="utf-8")) if os.path.exists(a.out) else {}
    url = a.zip or latest_dataset()
    source = os.path.basename(url)
    if not a.force and old.get("source") == source and set(old.get("stocks", {})) >= {s["ticker"] for s in stocks}:
        print(f"같은 자료 묶음({source}) — 그대로 둠")
        return
    want = {s["ticker"] for s in stocks}
    cusip_ticker = {c.upper(): t for c, t in json.load(open(a.tickers, encoding="utf-8")).items() if t in want}
    if a.zip:
        path = a.zip
    else:
        print(f"받는 중: {url}")
        fd, path = tempfile.mkstemp(suffix=".zip")
        with os.fdopen(fd, "wb") as f:
            f.write(get(url))
    period, hits, totals, names = collect(path, cusip_ticker)
    data = build(period, hits, totals, names, stocks, shares_outstanding([s["ticker"] for s in stocks if not s.get("adr")]))
    missing = sorted(want - set(data["stocks"]))
    if missing:
        print(f"보유 기관을 찾지 못한 종목: {missing}", file=sys.stderr)
    m = re.search(r"(\d{2}[a-z]{3}\d{4})-(\d{2}[a-z]{3}\d{4})", source)
    data = {
        "updated": dt.datetime.now(dt.timezone(dt.timedelta(hours=9))).isoformat(timespec="minutes"),
        "source": source,
        "filed_to": dt.datetime.strptime(m.group(2), "%d%b%Y").date().isoformat() if m else None,
        **data,
    }
    with open(a.out, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
        f.write("\n")
    print(f"{len(data['stocks'])}종목, 기준일 {period}")


if __name__ == "__main__":
    main()
