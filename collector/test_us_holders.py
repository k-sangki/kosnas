"""미국 종목별 기관 보유: 보고서 고르기와 금액 단위 오류 고치기"""

import unittest

from us_holders import build, fix_units, pick_filings

SUBS = [
    {"ACCESSION_NUMBER": "a1", "FILING_DATE": "10-NOV-2026", "SUBMISSIONTYPE": "13F-HR", "CIK": "1", "PERIODOFREPORT": "30-SEP-2026"},
    {"ACCESSION_NUMBER": "a2", "FILING_DATE": "20-NOV-2026", "SUBMISSIONTYPE": "13F-HR/A", "CIK": "1", "PERIODOFREPORT": "30-SEP-2026"},
    {"ACCESSION_NUMBER": "b1", "FILING_DATE": "12-NOV-2026", "SUBMISSIONTYPE": "13F-HR", "CIK": "2", "PERIODOFREPORT": "30-SEP-2026"},
    {"ACCESSION_NUMBER": "b2", "FILING_DATE": "21-NOV-2026", "SUBMISSIONTYPE": "13F-HR/A", "CIK": "2", "PERIODOFREPORT": "30-SEP-2026"},
    {"ACCESSION_NUMBER": "c1", "FILING_DATE": "01-OCT-2026", "SUBMISSIONTYPE": "13F-HR", "CIK": "3", "PERIODOFREPORT": "30-JUN-2026"},
    {"ACCESSION_NUMBER": "d1", "FILING_DATE": "13-NOV-2026", "SUBMISSIONTYPE": "13F-NT", "CIK": "4", "PERIODOFREPORT": "30-SEP-2026"},
]
COVERS = {"a2": {"AMENDMENTTYPE": "RESTATEMENT"}, "b2": {"AMENDMENTTYPE": "NEW HOLDINGS"}}


class T(unittest.TestCase):
    def test_pick(self):
        period, chosen = pick_filings(SUBS, COVERS)
        self.assertEqual(period, "2026-09-30")
        # 다시 낸 보고서는 원본을 대신하고, 추가 보고는 원본에 더한다. 다른 분기·보유 없는 보고서는 뺀다
        self.assertEqual(chosen, {"a2": "1", "b1": "2", "b2": "2"})

    def test_units(self):
        holders = {"1": [100.0, 1.0, [(100.0, 1.0)]], "2": [200.0, 2.0, [(200.0, 2.0)]], "3": [0.3, 3.0, [(0.3, 3.0)]]}
        rows, mid = fix_units(holders)
        self.assertEqual(mid, 100.0)
        fixed = {r[0]: r[2] for r in rows}
        self.assertEqual(fixed["3"], 300.0)  # 천 달러 단위로 적은 줄 → 주식 수 × 중앙값
        self.assertEqual(fixed["1"], 100.0)

    def test_build(self):
        hits = {"MU": {"1": [100.0, 1.0, [(100.0, 1.0)]], "2": [300.0, 3.0, [(300.0, 3.0)]]}}
        out = build("2026-09-30", hits, {"1": 1000.0, "2": 600.0}, {"1": "A", "2": "B"}, [{"ticker": "MU"}, {"ticker": "X"}], {"MU": (10, "2026-10-02")})
        mu = out["stocks"]["MU"]
        self.assertEqual([t["name"] for t in mu["top"]], ["B", "A"])
        self.assertEqual(mu["top"][0]["weight"], 50.0)
        self.assertEqual(mu["pct"], 40.0)
        self.assertNotIn("X", out["stocks"])


if __name__ == "__main__":
    unittest.main()
