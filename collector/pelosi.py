"""낸시 펠로시(미국 하원의원)의 주식 보유·거래 공시를 모은다(2026-12-16 SK).

    python collector/pelosi.py --out src/data/pelosi.json

- 의원은 13F 대상이 아니다. 대신 미국 하원 사무처(Clerk of the House)에
  ① 해마다 5월 연간 재산 신고(Financial Disclosure, 전년 12월 31일 기준 보유 자산과 가치 '구간')와
  ② 거래 뒤 45일 안에 거래 신고(Periodic Transaction Report, PTR — 날짜·사고팜·금액 '구간')를 낸다. 미국 정부 공개 자료다.
- 신고 목록은 해마다 묶음(YYYYFD.zip)으로, 각 신고는 PDF로 공개된다. PDF 글자(pdftotext -layout)를 칸 위치로 읽는다.
- 펠로시 본인보다 남편 폴 펠로시(SP) 계좌 거래가 대부분이다. 금액은 정확한 값이 아니라 구간이다.
"""

import argparse
import datetime as dt
import io
import json
import os
import re
import subprocess
import sys
import tempfile
import time
import urllib.request
import zipfile

BASE = "https://disclosures-clerk.house.gov/public_disc"
UA = {"User-Agent": "kosnas.com data collector (contact via site)"}
LAST, FIRST, STATE = "Pelosi", "Nancy", "CA11"

TAG = re.compile(r"\[(ST|OP|OL|EF|MF|RP|OT|AB|BA|CS|GS|OI|PS|DC|DB|FA|FN|IH|IR|5F|5P|CT|HN|RE|PM|VA|VI|WU)\]")
TICK = re.compile(r"\(([A-Z][A-Z.]{0,6})\)")
MONEY = re.compile(r"(Over \$[\d,]+|\$[\d,]+ - \$[\d,]+|\$[\d,]+ -|\$[\d,]+|None)")
DATE = re.compile(r"\b(\d{2}/\d{2}/\d{4})\b")


def get(url, tries=4):
    for k in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
                return r.read()
        except Exception:  # noqa: BLE001
            if k == tries - 1:
                raise
            time.sleep(3 * (k + 1))


def filings(year):
    """그해 신고 목록에서 펠로시 것: [(종류 O|P, 신고일 YYYY-MM-DD, 문서 번호)]"""
    z = zipfile.ZipFile(io.BytesIO(get(f"{BASE}/financial-pdfs/{year}FD.zip")))
    txt = z.read(f"{year}FD.txt").decode("utf-8", "ignore").splitlines()
    out = []
    for line in txt[1:]:
        c = line.split("\t")
        if len(c) >= 9 and c[1] == LAST and c[2] == FIRST and c[5] == STATE:
            m, d, y = c[7].split("/")
            out.append((c[4], f"{y}-{int(m):02d}-{int(d):02d}", c[8].strip()))
    return out


def pdf_lines(url):
    fd, path = tempfile.mkstemp(suffix=".pdf")
    with os.fdopen(fd, "wb") as f:
        f.write(get(url))
    try:
        return subprocess.run(["pdftotext", "-layout", path, "-"], capture_output=True, check=True).stdout.decode("utf-8", "ignore").splitlines()
    finally:
        os.remove(path)


def money(lo_text, hi_text):
    """'$1,000,001 -' + '$5,000,000' → (1000001, 5000000). 'Over $50,000,000' → (50000001, None). None → (0, 0)"""
    t = (lo_text or "").strip()
    if not t or t == "None":
        return 0, 0
    nums = [int(x.replace(",", "")) for x in re.findall(r"\$([\d,]+)", t)]
    if t.startswith("Over"):
        return nums[0] + 1, None
    if len(nums) == 2:
        return nums[0], nums[1]
    hi = re.search(r"\$([\d,]+)", hi_text or "")
    return nums[0], int(hi.group(1).replace(",", "")) if hi else None


def blocks(lines):
    """빈 줄로 나눈 덩어리(머리글·쪽 바뀜 줄은 뺀다)"""
    cur, out = [], []
    for ln in lines:
        if not ln.strip():
            if cur:
                out.append(cur)
                cur = []
            continue
        if re.match(r"\s*(Asset\s+Owner|ID\s+Owner|\$1,000\?|Type\s+Date|Gains >|\$200\?)", ln):
            continue
        cur.append(ln)
    if cur:
        out.append(cur)
    return out


def col_value(lines, start):
    """start 칸 근처에서 시작하는 금액 글자"""
    m = MONEY.search(lines[0], start)
    lo = m.group(1) if m else None
    hi = None
    if lo and lo.endswith("-"):
        for ln in lines[1:3]:
            mm = MONEY.search(ln, max(0, m.start() - 4))
            if mm and abs(mm.start() - m.start()) <= 6:
                hi = mm.group(1)
                break
    return lo, hi, (m.end() if m else start)


def desc_of(block):
    out, on = [], False
    for ln in block:
        s = ln.strip()
        if re.match(r"^(D|C)\s+:", s):
            on = True
            out.append(s.split(":", 1)[1].strip())
        elif on and not re.match(r"^[A-Z]\s+:", s):
            out.append(s)
        elif re.match(r"^[A-Z]\s+:", s):
            on = False
    return " ".join(out).strip() or None


def asset_head(block):
    """덩어리의 자산 이름·꼬리표·기호(앞쪽 칸 글자를 이어서)"""
    head = []
    for ln in block[:3]:
        left = re.split(r"\s{2,}(SP|JT|DC|Self)\b|\s{3,}\$|\s{3,}\d{2}/", ln.strip())[0]
        head.append(left.strip())
        if TAG.search(ln):
            break
    name = " ".join(h for h in head if h and not h.startswith("$"))
    tag = TAG.search(" ".join(block[:3]))
    tick = TICK.search(name)
    return re.sub(r"\s*\[[A-Z0-9]{2}\]\s*", " ", name).strip(), tag.group(1) if tag else None, tick.group(1) if tick else None


def annual(doc, year):
    """연간 재산 신고(전년 12월 31일 기준) 주식·옵션 보유"""
    lines = pdf_lines(f"{BASE}/financial-pdfs/{year}/{doc}.pdf")
    out = []
    for b in blocks(lines):
        name, tag, tick = asset_head(b)
        if tag not in ("ST", "OP") or not tick or DATE.search(" ".join(b[:2])):
            continue  # 주식·옵션만. 날짜가 있는 줄은 거래(B표)
        own = re.search(r"\s(SP|JT|DC|Self)\s", " " + b[0] + " ")
        row0 = b[0] if own else (b[0] + "  " + b[1] if len(b) > 1 else b[0])
        start = row0.find(own.group(1)) + 2 if own else 50
        lo, hi, _ = col_value([row0] + b[1:], start)
        low, high = money(lo, hi)
        out.append({"ticker": tick, "name": name, "kind": "option" if tag == "OP" else "stock", "low": low, "high": high, "desc": desc_of(b)})
    return out


TX = {"P": "buy", "S": "sell", "S (partial)": "sell_partial", "E": "exchange"}


def ptr(doc, year, filed):
    lines = pdf_lines(f"{BASE}/ptr-pdfs/{year}/{doc}.pdf")
    out = []
    for b in blocks(lines):
        if not re.match(r"^\s*(SP|JT|DC|Self)?\s*\S", b[0]) or not DATE.search(b[0]):
            continue
        name, tag, tick = asset_head([re.sub(r"^\s*(SP|JT|DC|Self)\s+", "", b[0])] + b[1:])
        if tag not in ("ST", "OP") or not tick:
            # 꼬리표가 다음 줄에 있을 때
            name, tag, tick = asset_head([re.sub(r"^\s*(SP|JT|DC|Self)\s+", "", b[0]) + " " + (b[1].strip() if len(b) > 1 else "")] + b[2:])
            if tag not in ("ST", "OP") or not tick:
                continue
        m = re.search(r"\s(P|S \(partial\)|S|E)\s+(\d{2}/\d{2}/\d{4})\s+(\d{2}/\d{2}/\d{4})", b[0])
        if not m:
            continue
        lo, hi, _ = col_value(b, m.end())
        low, high = money(lo, hi)
        mo, d, y = m.group(2).split("/")
        out.append({
            "date": f"{y}-{mo}-{d}", "filed": filed, "doc": doc, "ticker": tick, "name": name,
            "kind": "option" if tag == "OP" else "stock", "type": TX[m.group(1)], "low": low, "high": high, "desc": desc_of(b),
        })
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    this = dt.date.today().year
    years = [this - 1, this]
    fs = []
    for y in years:
        try:
            fs += [(y, *f) for f in filings(y)]
        except Exception as e:  # noqa: BLE001
            print(f"{y} 목록 실패: {e}", file=sys.stderr)
    ann = sorted([f for f in fs if f[1] == "O"], key=lambda f: f[2])
    if not ann:
        sys.exit("연간 신고를 찾지 못했다")
    ay, _, afiled, adoc = ann[-1]
    holdings = annual(adoc, ay)  # 2025년 목록의 연간 신고(2026년 5월 접수) = 2025년 말 기준
    as_of = f"{ay}-12-31"
    trades = []
    for y, kind, filed, doc in sorted(fs, key=lambda f: f[2]):
        if kind == "P":
            try:
                trades += ptr(doc, y, filed)
            except Exception as e:  # noqa: BLE001
                print(f"거래 신고 {doc} 실패: {e}", file=sys.stderr)
            time.sleep(0.5)
    trades = [t for t in trades if t["date"] > as_of]
    trades.sort(key=lambda t: (t["date"], t["ticker"]), reverse=True)
    body = {
        "updated": dt.datetime.now(dt.timezone(dt.timedelta(hours=9))).strftime("%Y-%m-%dT%H:%M+09:00"),
        "source": "Clerk of the U.S. House of Representatives — Financial Disclosure Reports",
        "annual": {"as_of": as_of, "filed": afiled, "doc": adoc, "url": f"{BASE}/financial-pdfs/{ay}/{adoc}.pdf"},
        "holdings": holdings,
        "trades": trades,
        "ptr_base": f"{BASE}/ptr-pdfs/",
    }
    json.dump(body, open(a.out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"보유 {len(holdings)}줄, {as_of} 뒤 거래 {len(trades)}건", file=sys.stderr)


if __name__ == "__main__":
    main()
