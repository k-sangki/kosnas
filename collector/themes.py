"""
테마 관련주(로봇·ESS·원전·양자컴퓨터·AI 데이터센터·자율주행·비만치료제·가상자산·유리기판·우주항공) 자료.

업종 분류(KSIC)로는 한 칸에 모이지 않지만 사람들이 '로봇 관련주'처럼 묶어 찾는 종목들이다.
사업보고서·공시에 적힌 사업 내용을 보고 직접 고른 목록이며(네이버 테마 등 남의 분류는 쓰지 않는다),
숫자는 DART 분기 실적(state/earnings)만 쓴다(2026-12-23, 시세는 상업적 이용이 안 되는 자료라 뺐다).
Collect KR 워크플로가 krx.py 다음에 돌린다.

    python collector/themes.py --stocks public/data/kr-stocks.json --state state --out src/data/kr-themes.json
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
from pathlib import Path

from compute import latest_quarter
from krx import REPORTS

# 테마 id → [(종목코드, 관련 사업)]. 고칠 때는 사업 내용이 공시로 확인되는 종목만 넣는다.
THEMES: dict[str, list[tuple[str, str]]] = {
    "robot": [
        ("277810", "휴머노이드·협동로봇"),
        ("454910", "협동로봇"),
        ("108490", "로봇 구동기(액추에이터)·배송로봇"),
        ("058610", "정밀 감속기·모터"),
        ("160190", "서보모터·로봇 구동부"),
        ("319400", "물류 자동화·물류로봇"),
        ("437730", "로봇 구동 모듈"),
        ("056080", "자율주행·청소 로봇"),
        ("090360", "산업용 로봇"),
        ("348340", "협동로봇"),
        ("090710", "산업용 로봇"),
        ("466100", "로봇 관제·자율주행 소프트웨어"),
        ("388720", "산업용 로봇·자동화 설비"),
        ("455900", "웨어러블 로봇"),
        ("389500", "하모닉 감속기"),
        ("004380", "직선 운동 부품(LM 가이드)"),
        ("117730", "진공 이송 로봇"),
        ("060280", "수술 로봇"),
        ("459510", "산업용 로봇"),
        ("140670", "모션 제어·서보 드라이브"),
        ("270660", "로봇청소기"),
    ],
    "ess": [
        ("373220", "ESS용 배터리"),
        ("006400", "ESS용 배터리"),
        ("096770", "배터리 자회사(SK온)"),
        ("066970", "LFP 양극재"),
        ("178320", "ESS 함체·전력 장치"),
        ("010120", "ESS 전력 변환·배전"),
        ("298040", "ESS 시스템"),
        ("107640", "ESS 냉각 장치"),
        ("453450", "ESS 운영·수요반응"),
    ],
    "nuclear": [
        ("034020", "원자로·증기발생기 주기기"),
        ("052690", "원전 설계"),
        ("051600", "원전 정비"),
        ("015760", "원전 운영(한국수력원자력 모회사)"),
        ("000720", "원전 시공"),
        ("047040", "원전 시공"),
        ("028260", "원전 시공"),
        ("032820", "원전 제어계측"),
        ("083650", "원전 보조기기"),
        ("105840", "원전 계측기"),
        ("006910", "원전 기자재"),
        ("094820", "원전·발전 정비"),
        ("019990", "원전용 밸브 구동기"),
        ("189860", "원전용 배전반"),
        ("046120", "방사선 관리·원전 해체"),
        ("126720", "원전 정비"),
    ],
    "quantum": [
        ("017670", "양자암호통신·아이온큐 지분"),
        ("030200", "양자암호통신"),
        ("032640", "양자내성암호 전용회선"),
        ("356680", "양자암호 VPN"),
        ("046970", "양자암호 광부품"),
        ("115500", "양자암호 보안칩"),
        ("115440", "양자암호 전송 장비"),
        ("042510", "양자내성암호"),
        ("203650", "양자내성암호"),
        ("456010", "보안칩·양자내성암호"),
    ],
    "datacenter": [
        ("018260", "클라우드·데이터센터 운영"),
        ("064400", "데이터센터 구축·운영"),
        ("093320", "인터넷 데이터센터(IDC)"),
        ("267260", "데이터센터용 변압기"),
        ("298040", "데이터센터용 변압기·전력 설비"),
        ("010120", "데이터센터 배전반·전력 설비"),
        ("007660", "AI 서버용 고다층 기판"),
        ("119850", "데이터센터 비상 발전기"),
        ("103590", "변압기·전선"),
        ("010170", "광섬유·광케이블"),
        ("138080", "광트랜시버"),
        ("053080", "데이터센터 냉각 설비"),
    ],
    "autonomous": [
        ("307950", "차량 소프트웨어·자율주행 지도"),
        ("012330", "자율주행 센서·제어 부품"),
        ("011070", "차량 카메라 모듈·라이다 부품"),
        ("204320", "운전자 보조 시스템(ADAS)"),
        ("464080", "라이다"),
        ("424960", "4D 이미징 레이더"),
        ("396270", "ADAS용 영상 처리 반도체"),
        ("054450", "차량용 반도체"),
        ("097520", "차량용 카메라 모듈"),
        ("317120", "차량 통신(V2X) 반도체"),
        ("370090", "차량 카메라 검사 장비"),
        ("118990", "차량 인포테인먼트·디지털 콕핏"),
    ],
    "obesity": [
        ("128940", "GLP-1 계열 비만 신약"),
        ("087010", "장기 지속형 펩타이드 제형"),
        ("347850", "먹는 펩타이드 비만·지방간염 치료제"),
        ("389470", "장기 지속형 주사제 기술"),
        ("170900", "비만 치료 신약 후보"),
        ("249420", "먹는 GLP-1 비만 치료제 후보"),
        ("000250", "GLP-1 복제약·경구 제형"),
        ("214260", "마이크로니들 패치 제형"),
    ],
    "crypto": [
        ("041190", "두나무(업비트) 지분"),
        ("003530", "두나무(업비트) 지분"),
        ("112040", "블록체인 게임·위믹스"),
        ("377300", "간편결제·스테이블코인 추진"),
        ("064260", "결제·가상자산 결제(페이코인)"),
        ("094480", "결제·블록체인 사업"),
        ("234340", "전자결제·스테이블코인 결제"),
        ("060250", "전자결제(PG)"),
        ("294570", "금융 데이터 API·결제"),
        ("279570", "인터넷은행·업비트 실명계좌"),
    ],
    "glass": [
        ("011790", "유리기판(자회사 앱솔릭스)"),
        ("009150", "반도체 패키지 유리기판"),
        ("161580", "유리기판 구멍 가공(TGV) 장비"),
        ("089010", "유리 식각"),
        ("112290", "유리기판 공정 소재"),
        ("204270", "유리 가공"),
        ("039030", "레이저 가공 장비"),
        ("420770", "기판 검사·수리 장비"),
    ],
    "space": [
        ("012450", "발사체 엔진·위성"),
        ("047810", "위성·항공기 제작"),
        ("272210", "위성·우주 통신"),
        ("099320", "지구 관측 위성"),
        ("211270", "위성 통신 단말"),
        ("189300", "위성 통신 안테나"),
        ("451760", "위성 지상국"),
        ("462350", "소형 발사체"),
        ("274090", "항공기 부품"),
        ("361390", "위성 탑재 부품"),
        ("474170", "위성 제작"),
        ("295310", "우주·항공용 특수 합금"),
        ("347700", "우주·항공용 특수 합금 유통"),
    ],
}

KEEP = ["code", "name", "market", "rs", "close", "chg", "fromHigh", "above50", "capEok", "base", "industry"]
OPT_KEEP = ["medValEok", "minValEok", "volRatio", "earnP", "opEok", "netEok", "revYoY"]


QKEYS = ("rev", "op", "net")


def eok(v: float | None) -> float | None:
    """원 → 억원(소수 한 자리)."""
    return None if v is None else round(v / 1e8, 1)


def load_reports(state: Path) -> dict[str, dict]:
    """state/earnings/{연도}_{보고서}.json 들 → 종목코드 → {'2026.3Q': 주요계정}."""
    names = {code: name for code, _, name in REPORTS}
    out: dict[str, dict] = {}
    for f in sorted((state / "earnings").glob("*_*.json")):
        year, report = f.stem.split("_")
        for c, v in json.loads(f.read_text())["data"].items():
            out.setdefault(c, {})[f"{year}.{names[report]}"] = v
    return out


def quarters(reports: dict, n: int = 5) -> list[dict]:
    """최근 n개 분기(오래된 것부터): {p, rev, op, net, rev0, op0} (억원, 0은 전년 같은 분기).
    사업보고서는 연간 값이라 같은 해 3분기 누적을 뺀 값을 4분기로 쓴다(latest_quarter와 같은 계산)."""
    out = []
    for p in sorted(reports):
        y, q = p.split(".")
        need = {p: reports[p]}
        if q == "4Q":
            if f"{y}.3Q" not in reports:
                continue
            need[f"{y}.3Q"] = reports[f"{y}.3Q"]
        got = latest_quarter(need)
        if got is None or got[0] != p:
            continue
        _, rev, op, net, rev0, op0 = got
        out.append({"p": p, "rev": eok(rev), "op": eok(op), "net": eok(net), "rev0": eok(rev0), "op0": eok(op0)})
    return out[-n:]


def build(stocks: dict, reports: dict[str, dict]) -> dict:
    """종목 이름·시장만 종목 자료에서 가져오고, 숫자는 모두 DART 분기 실적이다(시세는 쓰지 않는다)."""
    i = {c: k for k, c in enumerate(stocks["cols"])}
    rows = {r[i["code"]]: r for r in stocks["rows"]}
    out, last = {}, ""
    for tid, members in THEMES.items():
        items = []
        for code, note in members:
            r = rows.get(code)
            if r is None:  # 상장폐지·거래정지 등으로 자료가 없으면 뺀다
                continue
            q = quarters(reports.get(code, {}))
            if q:
                last = max(last, q[-1]["p"])
            items.append({"code": code, "name": r[i["name"]], "market": r[i["market"]], "note": note, "q": q})
        out[tid] = items
    for items in out.values():
        # 가장 최근 분기를 낸 회사끼리 영업이익 큰 순, 아직 안 낸 회사는 뒤로
        items.sort(key=lambda s: -s["q"][-1]["op"] if s["q"] and s["q"][-1]["p"] == last and s["q"][-1]["op"] is not None else float("inf"))
    return {"period": last, "themes": out}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--stocks", required=True, help="종목 이름·시장을 읽을 곳(kr-stocks.json)")
    ap.add_argument("--state", required=True, help="DART 분기 실적이 있는 곳(data 브랜치)")
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    data = build(json.loads(Path(a.stocks).read_text()), load_reports(Path(a.state)))
    if not data["period"]:
        raise SystemExit("DART 분기 실적이 없어 테마 자료를 쓰지 않습니다")
    out = Path(a.out)
    old = json.loads(out.read_text()) if out.exists() else {}
    today = dt.datetime.now(dt.timezone(dt.timedelta(hours=9))).date().isoformat()
    # updated는 실적이 실제로 바뀐 날(사이트맵 lastmod). 그대로면 파일도 그대로 둔다
    same = {k: v for k, v in old.items() if k != "updated"} == data
    data = {"updated": old["updated"] if same else today, **data}
    out.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n")
    print(data["period"], {k: len(v) for k, v in data["themes"].items()})


if __name__ == "__main__":
    main()
