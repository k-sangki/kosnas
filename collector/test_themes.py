"""테마 관련주 목록 점검: 코드 형식·중복, 자료가 없는 종목은 빠지는지, 분기 실적 계산."""

import unittest

from themes import THEMES, build, quarters

E = 1e8


def rep(rev, op, net):
    """[이번 3개월, 이번 누적, 전년 3개월, 전년 누적] 억원 → 원"""
    return {k: [None if x is None else x * E for x in v] for k, v in (("rev", rev), ("op", op), ("net", net))}


class ThemesTest(unittest.TestCase):
    def test_codes(self):
        for tid, members in THEMES.items():
            codes = [c for c, _ in members]
            self.assertEqual(len(codes), len(set(codes)), tid)
            for c, note in members:
                self.assertRegex(c, r"^\d{6}$")
                self.assertTrue(note)

    def test_quarters(self):
        r = {
            "2025.4Q": rep([100, None, 80, None], [10, None, -4, None], [5, None, 1, None]),
            "2025.3Q": rep([20, 60, 15, 50], [3, 7, 1, 2], [1, 3, 1, 1]),
            "2026.1Q": rep([30, 30, 25, 25], [-2, -2, 4, 4], [0, 0, 1, 1]),
        }
        q = quarters(r)
        self.assertEqual([x["p"] for x in q], ["2025.3Q", "2025.4Q", "2026.1Q"])
        # 4분기 = 연간 - 3분기 누적
        self.assertEqual((q[1]["rev"], q[1]["op"], q[1]["rev0"], q[1]["op0"]), (40, 3, 30, -6))
        self.assertEqual((q[2]["op"], q[2]["op0"]), (-2, 4))
        # 3분기 자료가 없으면 4분기는 만들지 않는다
        self.assertEqual(quarters({"2025.4Q": r["2025.4Q"]}), [])

    def test_build(self):
        cols = ["code", "name", "market", "close"]
        rows = [["277810", "레인보우로보틱스", "KOSDAQ", 100], ["454910", "두산로보틱스", "KOSPI", 100], ["108490", "로보티즈", "KOSDAQ", 1]]
        one = lambda op: {"2026.3Q": rep([10, 10, 10, 10], [op, op, 1, 1], [1, 1, 1, 1])}  # noqa: E731
        d = build({"cols": cols, "rows": rows}, {"277810": one(-5), "454910": one(9)})
        robot = d["themes"]["robot"]
        self.assertEqual([s["name"] for s in robot], ["두산로보틱스", "레인보우로보틱스", "로보티즈"])
        self.assertEqual(d["period"], "2026.3Q")
        self.assertNotIn("close", robot[0])
        self.assertEqual(robot[2]["q"], [])
        self.assertEqual(d["themes"]["ess"], [])


if __name__ == "__main__":
    unittest.main()
