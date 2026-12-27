"""섹터 실적 자료 점검: 대장주 코드·중복, 정렬, 시세가 섞이지 않는지."""

import unittest

from sector_earnings import build
from sector_leaders import LEADERS
from taxonomy import SECTORS

E = 1e8


def one(op, rev=10):
    v = {"rev": [rev, rev, 10, 10], "op": [op, op, 1, 1], "net": [1, 1, 1, 1]}
    return {"2026.3Q": {k: [x * E for x in a] for k, a in v.items()}}


class SectorEarningsTest(unittest.TestCase):
    def test_leaders(self):
        self.assertEqual(set(LEADERS), {sid for sid, _, _ in SECTORS} - {"etc"})
        codes = [c for xs in LEADERS.values() for c, _ in xs]
        self.assertEqual(len(codes), len(set(codes)))
        for c, why in (x for xs in LEADERS.values() for x in xs):
            self.assertRegex(c, r"^\d{6}$")
            self.assertNotRegex(why, "시가총액|시총|주가")

    def test_build(self):
        cols = ["code", "name", "market", "sector", "industry", "close"]
        rows = [
            ["005930", "삼성전자", "KOSPI", "semis", "메모리", 1],
            ["000660", "SK하이닉스", "KOSPI", "semis", "메모리", 1],
            ["111110", "늦은회사", "KOSDAQ", "semis", None, 1],
            ["222220", "기타회사", "KOSDAQ", None, None, 1],
        ]
        d = build({"cols": cols, "rows": rows}, [{"id": "semis-0", "sector": "semis", "name": "메모리"}], {"005930": one(5), "000660": one(9)})
        self.assertEqual(d["period"], "2026.3Q")
        self.assertEqual([s["id"] for s in d["sectors"]], ["semis"])
        s = d["sectors"][0]
        self.assertEqual([x["n"] for x in s["stocks"]], ["SK하이닉스", "삼성전자", "늦은회사"])
        self.assertEqual(s["stocks"][0]["q"], [["2026.3Q", 10.0, 9.0, 1.0, 10.0, 1.0]])
        self.assertEqual([c for c, _ in s["leaders"]], ["005930", "000660"])
        self.assertEqual(s["stocks"][0]["i"], "semis-0")
        self.assertEqual(set(s["stocks"][0]), {"c", "n", "m", "i", "q"})


if __name__ == "__main__":
    unittest.main()
