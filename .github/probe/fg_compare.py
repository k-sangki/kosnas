"""임시: 무기한선물 공탐 계산값과 CNN 공탐 과거 값을 함께 받아 비교용 파일로 남긴다(보정 계수 찾기용, 화면에 쓰지 않음)"""
import json
import sys
import urllib.request

sys.path.insert(0, "collector")
import fear_greed as fg  # noqa: E402


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()


out = {}
for name, coins in (("kr_all", fg.KR_ALL), ("kr_semi", fg.KR_SEMI), ("us_all", fg.US_ALL), ("us_semi", fg.US_SEMI)):
    out[name] = fg.series(fg.basket([fg.hl_daily(c) for c in coins]))
    out[name + "_px"] = fg.basket([fg.hl_daily(c) for c in coins])
for c in ("xyz:VIX", "xyz:GOLD", "xyz:XYZ100", "xyz:EWY", "xyz:KR200", "xyz:SP500"):
    try:
        out["px_" + c] = fg.hl_daily(c)
    except Exception as e:  # noqa: BLE001
        print("px fail", c, e)
try:
    out["cnn"] = json.loads(get("https://production.dataviz.cnn.io/index/fearandgreed/graphdata/2025-10-01"))
    print("CNN ok")
except Exception as e:  # noqa: BLE001
    print("CNN fail", e)
for u in ("https://en.macromicro.me/series/46960/south-korea-mm-fear-and-greed-index", "https://en.macromicro.me/charts/data/46960"):
    try:
        b = get(u)
        print("MM", u, len(b), b[:200])
    except Exception as e:  # noqa: BLE001
        print("MM fail", u, e)
json.dump(out, open("/tmp/fgc.json", "w"))
