import unittest

from kr_logos import codes


class Codes(unittest.TestCase):
    def test_both_shapes(self):
        data = {"sectors": [{"id": "semis", "stocks": [{"c": "005930", "n": "삼성전자"}]}], "themes": {"robot": [{"code": "0009K0", "name": "x"}]}}
        self.assertEqual(codes(data), {"005930", "0009K0"})


if __name__ == "__main__":
    unittest.main()
