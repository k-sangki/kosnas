import { describe, expect, it } from "vitest";
import sitemap from "@/app/sitemap";
import { GET as getRobots } from "@/app/robots.txt/route";
import { EARN_INDEXABLE, THIN_ECON, openEarn } from "@/lib/econ-pages";
import { ANT, MASTERS } from "@/lib/invest-test";
import { INDUSTRY_INDEX_MIN, MARKETS, industryPages, industryShown } from "@/lib/sectors";

const ORIGIN = "https://kosnas.com";

describe("sitemap 정책 회귀 테스트", () => {
  const entries = sitemap();
  const urls = entries.map((e) => e.url);
  const urlSet = new Set(urls);

  it("URL 중복이 없고 모두 https://kosnas.com 절대 URL 형식이다", () => {
    expect(entries.length).toBeGreaterThan(0);
    expect(urlSet.size).toBe(urls.length);

    for (const u of urls) {
      expect(u.startsWith(ORIGIN), u).toBe(true);
      const parsed = new URL(u);
      expect(parsed.origin).toBe(ORIGIN);
      expect(parsed.search).toBe("");
      expect(parsed.hash).toBe("");
    }
  });

  it("noindex 대상(/talk, /test/[type])을 사이트맵에 넣지 않는다", () => {
    expect(urlSet.has(`${ORIGIN}/talk`)).toBe(false);

    for (const r of [...MASTERS, ANT]) {
      expect(urlSet.has(`${ORIGIN}/test/${r.id}`), `/test/${r.id}`).toBe(false);
    }
  });

  it("본문이 얇은 지표(THIN_ECON)와 비색인 실적 페이지(EARN_INDEXABLE=false)를 제외한다", () => {
    for (const id of THIN_ECON) {
      expect(urlSet.has(`${ORIGIN}/econ/${id}`), `/econ/${id}`).toBe(false);
    }

    if (!EARN_INDEXABLE) {
      const earnUrls = urls.filter((u) => u.startsWith(`${ORIGIN}/econ/earnings/`));
      expect(earnUrls).toEqual([]);
      for (const p of openEarn) {
        expect(urlSet.has(`${ORIGIN}/econ/earnings/${p.slug}`), p.slug).toBe(false);
      }
    }
  });

  it(`표시 종목 수가 ${INDUSTRY_INDEX_MIN}개 미만인 산업 페이지를 제외한다`, () => {
    for (const m of MARKETS) {
      const thinIndustries = industryPages(m).filter((ind) => industryShown(m, ind) < INDUSTRY_INDEX_MIN);
      expect(thinIndustries.length).toBeGreaterThan(0);

      for (const ind of thinIndustries) {
        expect(urlSet.has(`${ORIGIN}/${m}/industry/${ind.id}`), `/${m}/industry/${ind.id}`).toBe(false);
      }
    }
  });
});

describe("robots.txt 정책 회귀 테스트", () => {
  it("필수 규칙(Disallow: /api/, Sitemap)을 포함하고 전체 차단(Disallow: /)이 없다", async () => {
    const res = getRobots();
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toContain("text/plain");

    const body = await res.text();
    const lines = body.split(/\r?\n/).map((line) => line.trim());

    expect(lines).toContain("Disallow: /api/");
    expect(lines).toContain("Disallow: /lab/");
    expect(lines).toContain(`Sitemap: ${ORIGIN}/sitemap.xml`);

    const globalBlockLines = lines.filter((line) => /^disallow:\s*\/$/i.test(line));
    expect(globalBlockLines).toEqual([]);
  });
});
