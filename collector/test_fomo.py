"""python -m unittest discover collector — 가짜 일봉으로 FOMO 계산 흐름을 점검한다."""

import random
import unittest
from datetime import date, timedelta

from fomo import gate, raw_features, series, summary


def fake(n=400, seed=3, drift=0.0):
    rnd = random.Random(seed)
    d0 = date(2025, 1, 1)
    out, c = {}, 100.0
    for i in range(n):
        c *= 1 + drift + rnd.gauss(0, 0.01)
        out[(d0 + timedelta(days=i)).isoformat()] = (c, c * 1.01, c * 0.99, c, 1000 + rnd.random() * 500)
    return out


class FomoTest(unittest.TestCase):
    def test_gate(self):
        self.assertEqual(gate(-3.0, 110, 100, 101), 0.1)
        self.assertEqual(gate(3.0, 110, 100, 110), 1.0)
        self.assertAlmostEqual(gate(0.0, 110, 100, 105), 0.5)

    def test_series(self):
        idx = fake()
        stocks = [fake(seed=s) for s in range(10, 70)]
        s = series(raw_features(idx, stocks, [fake(seed=1)], [fake(seed=2)]))
        self.assertGreater(len(s), 30)
        for x in s:
            self.assertTrue(0 <= x["score"] <= 100)
            self.assertEqual(set(x["parts"]), {"streak", "vel", "crowd", "skew"})
        m = summary(s)
        self.assertEqual(len(m["hist"]), 60)

    def test_rally_scores_higher(self):
        """마지막 10일 연속 급등이면 단기 추격 압박이 높게 나온다"""
        idx = fake()
        keys = sorted(idx)
        c = idx[keys[-11]][3]
        for k in keys[-10:]:
            c *= 1.02
            idx[k] = (c, c, c * 0.99, c, 1000)
        stocks = [fake(seed=s) for s in range(10, 40)]
        s = series(raw_features(idx, stocks, [fake(seed=1)], [fake(seed=2)]))
        self.assertGreaterEqual(s[-1]["parts"]["streak"], 90)


if __name__ == "__main__":
    unittest.main()
