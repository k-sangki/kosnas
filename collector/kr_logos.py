"""국내 종목 로고 채우기: 섹터·테마에 있는데 로고 파일이 없는 종목만 받는다.

    python collector/kr_logos.py --out public/logos/kr src/data/kr-sector-earnings.json src/data/kr-themes.json

받을 수 없는 종목은 건너뛴다(화면은 이름 첫 글자로 대신한다). Pillow가 필요하다.
"""
import argparse
import io
import json
import re
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

URL = "https://static.toss.im/png-icons/securities/icn-sec-fill-{}.png"
SIZE = 80
CODE = re.compile(r"[0-9A-Z]{6}")


def codes(node) -> set[str]:
    """자료 안 모든 종목 코드(섹터 자료는 c, 테마 자료는 code)"""
    if isinstance(node, list):
        return set().union(*map(codes, node)) if node else set()
    if not isinstance(node, dict):
        return set()
    found = {v for k in ("c", "code") if isinstance(v := node.get(k), str) and CODE.fullmatch(v)}
    return found.union(*map(codes, node.values()))


def fetch(code: str, out: Path) -> bool:
    from PIL import Image

    try:
        with urllib.request.urlopen(URL.format(code), timeout=15) as r:
            img = Image.open(io.BytesIO(r.read())).convert("RGBA")
    except (urllib.error.URLError, TimeoutError, OSError):
        return False
    img.resize((SIZE, SIZE), Image.LANCZOS).save(out / f"{code}.webp", quality=82)
    return True


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("data", type=Path, nargs="+")
    a = ap.parse_args()
    want = set().union(*(codes(json.loads(p.read_text())) for p in a.data))
    missing = sorted(c for c in want if not (a.out / f"{c}.webp").exists())
    with ThreadPoolExecutor(8) as ex:
        got = sum(ex.map(lambda c: fetch(c, a.out), missing))
    print(f"로고 {len(want)}종목 중 없던 것 {len(missing)}, 새로 받음 {got}")


if __name__ == "__main__":
    main()
