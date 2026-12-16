import { metadata as briefMeta } from "@/app/brief/page";
import { metadata as talkMeta } from "@/app/talk/page";
import { archive } from "@/lib/brief-archive";
import { INVESTORS } from "@/lib/investors13f";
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
    expect(urlSet.has(ORIGIN)).toBe(true);
    expect(urlSet.has(`${ORIGIN}/terms`)).toBe(true);

    for (const u of urls) {
      expect(u.startsWith(ORIGIN), u).toBe(true);
      const parsed = new URL(u);
      expect(parsed.origin).toBe(ORIGIN);
      expect(parsed.search).toBe("");
      expect(parsed.hash).toBe("");
    }
  });

  it("개별 투자자 페이지는 공통 갱신일이 아닌 투자자별 SEC 신고일(filed)을 lastModified로 쓴다", () => {
    const byUrl = new Map(entries.map((e) => [e.url, e.lastModified]));
    const distinct = new Set<string>();
    for (const inv of INVESTORS) {
      const lm = byUrl.get(`${ORIGIN}/investors/${inv.id}`);
      expect(lm).toBeInstanceOf(Date);
      const iso = (lm as Date).toISOString();
      expect(iso).toBe(new Date(`${inv.filed}T00:00:00+09:00`).toISOString());
      distinct.add(iso);
    }
    expect(distinct.size).toBeGreaterThan(1);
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

describe("메타데이터·색인 정합성 회귀 테스트", () => {
  it("빈 /brief 페이지는 사이트맵 제외와 동일하게 noindex,follow를 적용한다", () => {
    if (archive.length === 0) {
      expect(briefMeta.robots).toEqual({ index: false, follow: true });
    } else {
      expect(briefMeta.robots).toBeUndefined();
    }
  });

  it("/talk 제목에 브랜드 접미사가 중복되지 않는다", () => {
    expect(typeof talkMeta.title === "string" ? talkMeta.title : "").not.toContain("코스나스");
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
