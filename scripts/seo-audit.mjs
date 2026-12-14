// Next.js 정적 빌드 산출물(.next/server/app/)의 SEO·HTML 상태를 전수 진단한다.
// 외부 의존성 없이 Node 22 표준 모듈만 사용한다.
//
// 사용법:
//   node scripts/seo-audit.mjs [--strict] [--json <path>] [--dir <path>]

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const DEFAULT_APP_DIR = ".next/server/app";
const SITE_ORIGIN = "https://kosnas.com";
const DOUBLE_SUFFIX_RE = /\|\s*코스나스\s*\|\s*코스나스/;

function parseArgs(argv) {
  const opts = { strict: false, jsonPath: null, appDir: DEFAULT_APP_DIR };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--strict") {
      opts.strict = true;
    } else if (arg === "--json") {
      const next = argv[++i];
      if (!next || next.startsWith("--")) {
        console.error("seo-audit: --json 옵션 뒤에 파일 경로가 필요합니다.");
        process.exit(2);
      }
      opts.jsonPath = next;
    } else if (arg === "--dir") {
      const next = argv[++i];
      if (!next || next.startsWith("--")) {
        console.error("seo-audit: --dir 옵션 뒤에 디렉토리 경로가 필요합니다.");
        process.exit(2);
      }
      opts.appDir = next;
    } else if (arg === "-h" || arg === "--help") {
      console.log("Usage: node scripts/seo-audit.mjs [--strict] [--json <path>] [--dir <path>]");
      process.exit(0);
    } else {
      console.error(`seo-audit: 알 수 없는 옵션: ${arg}`);
      process.exit(2);
    }
  }
  return opts;
}

function decodeEntities(str) {
  return str
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)));
}

function parseAttrs(attrText) {
  const attrs = {};
  const re = /([a-zA-Z_:][\w:.-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  for (const m of attrText.matchAll(re)) {
    const key = m[1].toLowerCase();
    const raw = m[2] ?? m[3] ?? m[4] ?? "";
    attrs[key] = decodeEntities(raw);
  }
  return attrs;
}

function extractHeadMeta(html) {
  const titleMatch = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? decodeEntities(titleMatch[1]).replace(/\s+/g, " ").trim() : "";

  let canonical = "";
  for (const m of html.matchAll(/<link\b([^>]*)>/gi)) {
    const attrs = parseAttrs(m[1]);
    const relTokens = (attrs.rel ?? "").toLowerCase().split(/\s+/).filter(Boolean);
    if (relTokens.includes("canonical") && attrs.href) {
      canonical = attrs.href.trim();
      break;
    }
  }

  let robots = "";
  let description = "";
  for (const m of html.matchAll(/<meta\b([^>]*)>/gi)) {
    const attrs = parseAttrs(m[1]);
    const name = (attrs.name ?? "").toLowerCase();
    if (name === "robots" && !robots) robots = (attrs.content ?? "").trim();
    if (name === "description" && !description) description = (attrs.content ?? "").trim();
  }

  const hasH1 = /<h1(?:\s[^>]*)?>[\s\S]*?<\/h1>/i.test(html);
  const isNoindex = /\bnoindex\b/i.test(robots);

  return { title, canonical, robots, description, hasH1, isNoindex };
}

function walkHtmlFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkHtmlFiles(full));
    } else if (entry.isFile() && entry.name.endsWith(".html")) {
      out.push(full);
    }
  }
  return out.sort();
}

function normalizeRoute(pathname) {
  if (!pathname || pathname === "/") return "/";
  const trimmed = pathname.replace(/\/+$/, "");
  return trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
}

function routeToHtmlPath(appDir, route) {
  if (route === "/") {
    return path.join(appDir, "index.html");
  }
  const clean = route.replace(/^\/+/, "");
  const direct = path.join(appDir, `${clean}.html`);
  if (existsSync(direct)) return direct;
  const nested = path.join(appDir, clean, "index.html");
  if (existsSync(nested)) return nested;
  return direct;
}

function htmlRelToRoute(relPath) {
  const posix = relPath.split(path.sep).join("/");
  if (posix === "index.html") return "/";
  if (posix.endsWith("/index.html")) return `/${posix.slice(0, -"/index.html".length)}`;
  return `/${posix.slice(0, -".html".length)}`;
}

function parseSitemap(xml) {
  const entries = [];
  for (const m of xml.matchAll(/<url>([\s\S]*?)<\/url>/gi)) {
    const block = m[1];
    const loc = block.match(/<loc>([\s\S]*?)<\/loc>/i)?.[1]?.trim() ?? "";
    const lastmod = block.match(/<lastmod>([\s\S]*?)<\/lastmod>/i)?.[1]?.trim() ?? null;
    const changefreq = block.match(/<changefreq>([\s\S]*?)<\/changefreq>/i)?.[1]?.trim() ?? null;
    const priority = block.match(/<priority>([\s\S]*?)<\/priority>/i)?.[1]?.trim() ?? null;
    if (loc) entries.push({ loc: decodeEntities(loc), lastmod, changefreq, priority });
  }
  return entries;
}

function parseRobots(text) {
  const groups = [];
  const sitemaps = [];
  let current = null;

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, "").trim();
    if (!line) continue;
    const idx = line.indexOf(":");
    if (idx === -1) continue;
    const field = line.slice(0, idx).trim().toLowerCase();
    const value = line.slice(idx + 1).trim();

    if (field === "sitemap") {
      sitemaps.push(value);
      continue;
    }
    if (field === "user-agent") {
      if (!current || current.rules.length > 0) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value);
      continue;
    }
    if ((field === "allow" || field === "disallow") && current) {
      current.rules.push({ type: field, value });
    }
  }

  const rulesFor = (agentName) => {
    const target = agentName.toLowerCase();
    const specific = groups
      .filter((g) => g.agents.some((a) => a.toLowerCase() === target))
      .flatMap((g) => g.rules);
    if (specific.length > 0) return specific;
    return groups
      .filter((g) => g.agents.some((a) => a === "*"))
      .flatMap((g) => g.rules);
  };

  const wildcardRules = rulesFor("*");
  const googlebotRules = rulesFor("googlebot");

  const blocksAll = (rules) => rules.some((r) => r.type === "disallow" && r.value === "/");
  const hasDisallow = (rules, prefix) => rules.some((r) => r.type === "disallow" && r.value === prefix);

  return {
    sitemaps,
    hasSitemap: sitemaps.length > 0,
    userAgents: groups.flatMap((g) => g.agents),
    blocksAllWildcard: blocksAll(wildcardRules),
    blocksAllGooglebot: blocksAll(googlebotRules),
    disallowsApi: hasDisallow(wildcardRules, "/api/"),
    disallowsLab: hasDisallow(wildcardRules, "/lab/"),
  };
}

function extractMainBodyText(html) {
  const bodyMatch = html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
  let text = bodyMatch ? bodyMatch[1] : html;
  for (const tag of ["script", "style", "header", "footer", "nav", "noscript"]) {
    text = text.replace(new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}>`, "gi"), " ");
  }
  text = text.replace(/<[^>]+>/g, " ");
  text = decodeEntities(text);
  return text.replace(/\s+/g, " ").trim();
}

function buildShingles(tokens, k = 5) {
  const set = new Set();
  for (let i = 0; i <= tokens.length - k; i++) {
    set.add(tokens.slice(i, i + k).join(" "));
  }
  return set;
}

function measureSimilarity(homeHtml, nightHtml) {
  const homeText = extractMainBodyText(homeHtml);
  const nightText = extractMainBodyText(nightHtml);
  const homeTokens = homeText ? homeText.split(/\s+/) : [];
  const nightTokens = nightText ? nightText.split(/\s+/) : [];
  const homeSet = buildShingles(homeTokens, 5);
  const nightSet = buildShingles(nightTokens, 5);

  let common = 0;
  for (const s of homeSet) {
    if (nightSet.has(s)) common++;
  }

  const pct = (num, den) => (den > 0 ? Number(((num / den) * 100).toFixed(1)) : 0);

  return {
    homeChars: homeText.length,
    nightChars: nightText.length,
    homeTokens: homeTokens.length,
    nightTokens: nightTokens.length,
    homeShingles: homeSet.size,
    nightShingles: nightSet.size,
    common,
    homeOverlapPct: pct(common, homeSet.size),
    nightOverlapPct: pct(common, nightSet.size),
  };
}

function isSnapTargetRoute(route) {
  return (
    route === "/" ||
    route === "/night" ||
    route.startsWith("/night/") ||
    route.startsWith("/live/") ||
    route === "/weekend-oil" ||
    route === "/us"
  );
}

function inspectInitialHtml(route, html) {
  const bodyMatch = html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
  let body = bodyMatch ? bodyMatch[1] : html;
  body = body
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "");

  const snapElements = [];
  const snapRe = /<([a-z][a-z0-9-]*)\b([^>]*\bdata-snap\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)[^>]*)>([\s\S]*?)<\/\1>/gi;
  for (const m of body.matchAll(snapRe)) {
    const tag = m[1].toLowerCase();
    const attrs = parseAttrs(m[2]);
    const text = decodeEntities(m[3].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
    const dataAttrs = {};
    for (const [k, v] of Object.entries(attrs)) {
      if (k.startsWith("data-")) dataAttrs[k] = v;
    }
    const isPlaceholder = text.includes("…") || text.includes("불러오는 중");
    snapElements.push({
      tag,
      className: attrs.class ?? "",
      attrs: dataAttrs,
      text,
      isPlaceholder,
    });
  }

  const ellipsisElements = [];
  const placeholderCounts = {
    "tile-price": 0,
    "quote-val": 0,
    "qs-price": 0,
    "tile-sub": 0,
    "wall-empty": 0,
    "data-snap": 0,
    other: 0,
  };

  const ellipsisRe = /<([a-z][a-z0-9-]*)\b([^>]*)>([^<]*…[^<]*)<\/\1>/gi;
  for (const m of body.matchAll(ellipsisRe)) {
    const tag = m[1].toLowerCase();
    const attrs = parseAttrs(m[2]);
    const text = decodeEntities(m[3]).replace(/\s+/g, " ").trim();
    const className = attrs.class ?? "";
    const classes = className.split(/\s+/).filter(Boolean);
    const dataSnap = attrs["data-snap"] ?? null;

    ellipsisElements.push({ tag, className, dataSnap, text });

    if (classes.includes("tile-price")) placeholderCounts["tile-price"]++;
    else if (classes.includes("quote-val")) placeholderCounts["quote-val"]++;
    else if (classes.includes("qs-price")) placeholderCounts["qs-price"]++;
    else if (dataSnap) placeholderCounts["data-snap"]++;
    else if (classes.includes("tile-sub")) placeholderCounts["tile-sub"]++;
    else if (classes.includes("wall-empty")) placeholderCounts["wall-empty"]++;
    else placeholderCounts.other++;
  }

  const plainBody = decodeEntities(body.replace(/<[^>]+>/g, " "));
  const ellipsisTotal = (plainBody.match(/…/g) ?? []).length;

  return {
    route,
    snapElements,
    snapCount: snapElements.length,
    placeholderSnapCount: snapElements.filter((s) => s.isPlaceholder).length,
    ellipsisTotal,
    ellipsisElementCount: ellipsisElements.length,
    placeholderCounts,
    ellipsisElements,
  };
}

function routeGroup(route) {
  if (route === "/") return "/";
  const parts = route.split("/").filter(Boolean);
  if (parts.length === 1) return `/${parts[0]}`;
  if (parts[0] === "kr" && parts.length >= 3) return `/kr/${parts[1]}/*`;
  return `/${parts[0]}/*`;
}

function runAudit(appDir) {
  const errors = [];
  const warnings = [];

  const sitemapPath = path.join(appDir, "sitemap.xml.body");
  const robotsPath = path.join(appDir, "robots.txt.body");

  if (!existsSync(appDir)) {
    errors.push(`빌드 산출물 디렉토리가 없습니다: ${appDir} (먼저 npm run build를 실행하세요)`);
    return { appDir, errors, warnings };
  }
  if (!existsSync(sitemapPath)) {
    errors.push(`사이트맵 산출물이 없습니다: ${sitemapPath}`);
  }
  if (!existsSync(robotsPath)) {
    errors.push(`robots.txt 산출물이 없습니다: ${robotsPath}`);
  }
  if (errors.length > 0) {
    return { appDir, errors, warnings };
  }

  // 1. robots.txt 점검
  const robotsText = readFileSync(robotsPath, "utf8");
  const robots = parseRobots(robotsText);
  if (robots.blocksAllWildcard) errors.push("robots.txt: User-agent: * 에 Disallow: / 전체 차단이 있습니다.");
  if (robots.blocksAllGooglebot) errors.push("robots.txt: Googlebot 에 Disallow: / 전체 차단이 있습니다.");
  if (!robots.hasSitemap) errors.push("robots.txt: Sitemap 선언이 없습니다.");
  if (!robots.disallowsApi) errors.push("robots.txt: User-agent: * 에 Disallow: /api/ 가 없습니다.");
  if (!robots.disallowsLab) errors.push("robots.txt: User-agent: * 에 Disallow: /lab/ 가 없습니다.");

  // 2. 사이트맵 URL 전수 검증
  const sitemapXml = readFileSync(sitemapPath, "utf8");
  const entries = parseSitemap(sitemapXml);
  const sitemapPathSet = new Set();
  const titleMap = new Map();

  const missingHtml = [];
  const canonicalMismatches = [];
  let homeTrailingSlashMismatch = null;
  const noindexPages = [];
  const missingTitle = [];
  const missingDescription = [];
  const missingH1 = [];
  const doubleSuffixSitemap = [];

  const htmlByRoute = new Map();
  let homeLoc = null;

  for (const entry of entries) {
    let parsedUrl;
    try {
      parsedUrl = new URL(entry.loc);
    } catch {
      errors.push(`사이트맵에 잘못된 URL이 있습니다: ${entry.loc}`);
      continue;
    }
    const route = normalizeRoute(parsedUrl.pathname);
    sitemapPathSet.add(route);
    if (route === "/") homeLoc = entry.loc;

    const fp = routeToHtmlPath(appDir, route);
    if (!existsSync(fp)) {
      missingHtml.push(entry.loc);
      errors.push(`사이트맵 URL의 정적 HTML이 없습니다: ${entry.loc} (${fp})`);
      continue;
    }

    const html = readFileSync(fp, "utf8");
    htmlByRoute.set(route, html);
    const meta = extractHeadMeta(html);

    if (meta.isNoindex) {
      noindexPages.push({ loc: entry.loc, robots: meta.robots });
      errors.push(`사이트맵 URL에 noindex가 설정되어 있습니다: ${entry.loc} (${meta.robots})`);
    }
    if (!meta.title) {
      missingTitle.push(entry.loc);
      errors.push(`<title> 누락: ${entry.loc}`);
    } else {
      const list = titleMap.get(meta.title) ?? [];
      list.push(entry.loc);
      titleMap.set(meta.title, list);
      if (DOUBLE_SUFFIX_RE.test(meta.title)) {
        doubleSuffixSitemap.push({ loc: entry.loc, title: meta.title });
        warnings.push(`이중 타이틀 접미사(사이트맵): ${entry.loc} -> ${meta.title}`);
      }
    }
    if (!meta.description) {
      missingDescription.push(entry.loc);
      errors.push(`<meta name="description"> 누락: ${entry.loc}`);
    }
    if (!meta.hasH1) {
      missingH1.push(entry.loc);
      errors.push(`<h1> 누락: ${entry.loc}`);
    }

    if (!meta.canonical) {
      canonicalMismatches.push({ loc: entry.loc, canonical: "(missing)" });
      errors.push(`<link rel="canonical"> 누락: ${entry.loc}`);
    } else if (meta.canonical !== entry.loc) {
      const stripSlash = (u) => u.replace(/\/+$/, "");
      if (route === "/" && stripSlash(meta.canonical) === stripSlash(entry.loc)) {
        homeTrailingSlashMismatch = { loc: entry.loc, canonical: meta.canonical };
        warnings.push(`홈 canonical 끝 슬래시 불일치: sitemap=${entry.loc}, canonical=${meta.canonical}`);
      } else {
        canonicalMismatches.push({ loc: entry.loc, canonical: meta.canonical });
        errors.push(`canonical 불일치: sitemap=${entry.loc}, canonical=${meta.canonical}`);
      }
    }
  }

  const duplicateTitles = [];
  for (const [title, urls] of titleMap.entries()) {
    if (urls.length > 1) {
      duplicateTitles.push({ title, urls });
      errors.push(`중복 <title> (${urls.length}건): "${title}" -> ${urls.join(", ")}`);
    }
  }

  // 3. 비사이트맵 페이지 색인 누수 점검
  const allHtmlFiles = walkHtmlFiles(appDir);
  const internalNextPages = [];
  const nonSitemapPages = [];
  const indexableLeaks = [];
  const doubleSuffixNonSitemap = [];

  for (const fp of allHtmlFiles) {
    const rel = path.relative(appDir, fp);
    const route = htmlRelToRoute(rel);
    if (sitemapPathSet.has(route)) continue;

    if (route.startsWith("/_")) {
      internalNextPages.push(route);
      continue;
    }

    const html = readFileSync(fp, "utf8");
    const meta = extractHeadMeta(html);
    const info = {
      route,
      title: meta.title,
      robots: meta.robots,
      isNoindex: meta.isNoindex,
    };
    nonSitemapPages.push(info);

    if (DOUBLE_SUFFIX_RE.test(meta.title)) {
      doubleSuffixNonSitemap.push({ route, title: meta.title, robots: meta.robots });
      warnings.push(`이중 타이틀 접미사(비사이트맵): ${route} -> ${meta.title}`);
    }

    if (!meta.isNoindex) {
      const isEmptyBrief =
        route === "/brief" &&
        (html.includes("아직 모인 요약이 없어요") || !html.includes("brief-day"));
      indexableLeaks.push({ ...info, isEmptyBrief });
      warnings.push(
        `비사이트맵 색인 허용 누수: ${route} (robots="${meta.robots || "default"}"${isEmptyBrief ? ", 빈 /brief 페이지" : ""})`,
      );
    }
  }

  // 4. 내부 링크 그래프 분석 (사이트맵 URL 초기 HTML 기준)
  const incomingSources = new Map([...sitemapPathSet].map((r) => [r, new Set()]));
  const homeInternalTargets = new Set();
  const homeExternalTargets = new Set();
  let homeInternalTotal = 0;
  let homeExternalTotal = 0;
  let homeDirectLinksToNight = 0;

  for (const [fromRoute, html] of htmlByRoute.entries()) {
    for (const m of html.matchAll(/<a\b([^>]*)>/gi)) {
      const attrs = parseAttrs(m[1]);
      const href = (attrs.href ?? "").trim();
      if (
        !href ||
        href.startsWith("#") ||
        href.startsWith("mailto:") ||
        href.startsWith("tel:") ||
        href.startsWith("javascript:")
      ) {
        continue;
      }

      let targetRoute = null;
      if (href.startsWith("/")) {
        targetRoute = normalizeRoute(href.split(/[?#]/)[0]);
      } else if (/^https?:\/\//i.test(href)) {
        try {
          const parsed = new URL(href);
          if (parsed.origin === SITE_ORIGIN) {
            targetRoute = normalizeRoute(parsed.pathname);
          } else if (fromRoute === "/") {
            homeExternalTotal++;
            homeExternalTargets.add(href);
          }
        } catch {
          // ignore malformed href
        }
      }

      if (targetRoute !== null) {
        if (fromRoute === "/") {
          homeInternalTotal++;
          homeInternalTargets.add(targetRoute);
          if (targetRoute === "/night") homeDirectLinksToNight++;
        }
        if (targetRoute !== fromRoute && incomingSources.has(targetRoute)) {
          incomingSources.get(targetRoute).add(fromRoute);
        }
      }
    }
  }

  const incomingList = [...incomingSources.entries()]
    .map(([route, sources]) => ({ route, count: sources.size }))
    .sort((a, b) => a.count - b.count || a.route.localeCompare(b.route));

  const orphans = incomingList.filter((x) => x.count === 0).map((x) => x.route);
  const lowIncoming = incomingList.filter((x) => x.count === 1).map((x) => x.route);

  if (orphans.length > 0) {
    warnings.push(`고아 페이지(유입 링크 0건): ${orphans.join(", ")}`);
  }
  if (homeDirectLinksToNight === 0) {
    warnings.push('홈(/)에서 /night로 가는 직접 링크(<a href="/night">)가 없습니다.');
  }

  // 5. 본문 5어절 유사도 측정 (/ vs /night)
  const homeHtml = htmlByRoute.get("/") ?? "";
  const nightHtml = htmlByRoute.get("/night") ?? "";
  const similarity = homeHtml && nightHtml ? measureSimilarity(homeHtml, nightHtml) : null;
  if (similarity && (similarity.homeOverlapPct >= 50 || similarity.nightOverlapPct >= 50)) {
    warnings.push(
      `/ vs /night 본문 5어절 유사도 과다: homeOverlap=${similarity.homeOverlapPct}%, nightOverlap=${similarity.nightOverlapPct}% (공통 ${similarity.common}개)`,
    );
  }

  // 6. 초기 HTML [data-snap] 및 대기 상태(…) 점검
  const targetRoutes = [...htmlByRoute.keys()].filter(isSnapTargetRoute).sort();
  const initialHtmlPages = targetRoutes.map((route) => inspectInitialHtml(route, htmlByRoute.get(route)));
  const totalSnapElements = initialHtmlPages.reduce((sum, p) => sum + p.snapCount, 0);
  const placeholderSnapElements = initialHtmlPages.reduce((sum, p) => sum + p.placeholderSnapCount, 0);
  const totalEllipsisElements = initialHtmlPages.reduce((sum, p) => sum + p.ellipsisElementCount, 0);
  const homeInitial = initialHtmlPages.find((p) => p.route === "/") ?? null;

  if (placeholderSnapElements > 0) {
    warnings.push(
      `초기 HTML [data-snap] 대기 상태 잔존: ${placeholderSnapElements}/${totalSnapElements}개 요소 (${initialHtmlPages.length}개 대상 페이지, "…" 요소 총 ${totalEllipsisElements}개)`,
    );
  }

  // 7. 사이트맵 lastmod 정합성
  const homeHasTrailingSlash = homeLoc ? homeLoc.endsWith("/") : false;
  if (homeLoc && !homeHasTrailingSlash) {
    warnings.push(`사이트맵 홈 URL 끝 슬래시 누락: ${homeLoc} (권장: ${SITE_ORIGIN}/)`);
  }

  const missingLastmod = entries.filter((e) => !e.lastmod).map((e) => e.loc);
  if (missingLastmod.length > 0) {
    warnings.push(`사이트맵 lastmod 누락: ${missingLastmod.length}개 URL`);
  }

  const lastmodByDate = {};
  const groupAcc = new Map();
  for (const entry of entries) {
    const route = normalizeRoute(new URL(entry.loc).pathname);
    const group = routeGroup(route);
    const stamp = entry.lastmod ?? "(missing)";
    lastmodByDate[stamp] = (lastmodByDate[stamp] ?? 0) + 1;

    if (!groupAcc.has(group)) {
      groupAcc.set(group, { total: 0, missing: 0, stamps: {} });
    }
    const g = groupAcc.get(group);
    g.total++;
    if (!entry.lastmod) g.missing++;
    g.stamps[stamp] = (g.stamps[stamp] ?? 0) + 1;
  }

  const lastmodByGroup = {};
  const bulkSameDateGroups = [];
  for (const [group, g] of [...groupAcc.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    const nonMissingStamps = Object.keys(g.stamps).filter((k) => k !== "(missing)");
    lastmodByGroup[group] = {
      total: g.total,
      missing: g.missing,
      uniqueDates: nonMissingStamps.length,
      stamps: g.stamps,
    };
    if (g.total >= 5 && g.missing === 0 && nonMissingStamps.length === 1) {
      bulkSameDateGroups.push({ group, count: g.total, lastmod: nonMissingStamps[0] });
    }
  }

  const bulkInvestorsOrEcon = bulkSameDateGroups.filter(
    (g) => g.group === "/investors/*" || g.group === "/econ/*",
  );
  if (bulkInvestorsOrEcon.length > 0) {
    warnings.push(
      `동일 lastmod 일괄 사용(개별 갱신일 미구분): ${bulkInvestorsOrEcon.map((g) => `${g.group}(${g.count}건=${g.lastmod})`).join(", ")}`,
    );
  }

  return {
    generatedAt: new Date().toISOString(),
    appDir,
    summary: {
      sitemapUrls: entries.length,
      staticHtmlFiles: allHtmlFiles.length,
      nonSitemapPages: nonSitemapPages.length,
      errorCount: errors.length,
      warningCount: warnings.length,
    },
    sitemap: {
      total: entries.length,
      missingHtml,
      canonicalMismatches,
      homeTrailingSlashMismatch,
      noindexPages,
      missingTitle,
      missingDescription,
      missingH1,
      duplicateTitles,
      doubleSuffixSitemap,
    },
    nonSitemap: {
      total: nonSitemapPages.length,
      internalNextPages,
      noindexCount: nonSitemapPages.filter((p) => p.isNoindex).length,
      indexableLeaks,
      doubleSuffixNonSitemap,
    },
    robots,
    linkGraph: {
      orphans,
      lowIncoming,
      home: {
        internalUniqueCount: homeInternalTargets.size,
        internalTotalCount: homeInternalTotal,
        externalUniqueCount: homeExternalTargets.size,
        externalTotalCount: homeExternalTotal,
        directLinksToNight: homeDirectLinksToNight,
        linksToNight: homeDirectLinksToNight > 0,
      },
      nightIncomingCount: incomingSources.get("/night")?.size ?? 0,
      incomingDistribution: incomingList,
    },
    similarity,
    initialHtml: {
      totalTargetPages: initialHtmlPages.length,
      totalSnapElements,
      placeholderSnapElements,
      totalEllipsisElements,
      homeSnapCount: homeInitial?.snapCount ?? 0,
      homeEllipsisElementCount: homeInitial?.ellipsisElementCount ?? 0,
      pages: initialHtmlPages,
    },
    lastmod: {
      homeUrl: homeLoc,
      homeHasTrailingSlash,
      missingCount: missingLastmod.length,
      missingUrls: missingLastmod,
      byDate: lastmodByDate,
      byGroup: lastmodByGroup,
      bulkSameDateGroups,
    },
    errors,
    warnings,
  };
}

function printReport(report) {
  const s = report.summary;
  console.log("=== KosNas SEO Static Build Audit ===");
  console.log(`Target dir: ${report.appDir}`);
  if (!s) {
    for (const err of report.errors) console.log(`  [ERROR] ${err}`);
    return;
  }

  console.log(
    `Pages: sitemap=${s.sitemapUrls}, staticHTML=${s.staticHtmlFiles}, nonSitemap=${s.nonSitemapPages} (Next internal=${report.nonSitemap.internalNextPages.length})`,
  );

  console.log("\n[1] Sitemap URL 검증");
  console.log(`  - HTML 누락: ${report.sitemap.missingHtml.length}`);
  console.log(`  - canonical 불일치: ${report.sitemap.canonicalMismatches.length} (홈 끝 슬래시 불일치: ${report.sitemap.homeTrailingSlashMismatch ? "YES" : "NO"})`);
  console.log(`  - noindex 포함: ${report.sitemap.noindexPages.length}`);
  console.log(
    `  - 메타/제목 누락: title=${report.sitemap.missingTitle.length}, description=${report.sitemap.missingDescription.length}, h1=${report.sitemap.missingH1.length}`,
  );
  console.log(
    `  - 중복 title: ${report.sitemap.duplicateTitles.length}, 이중 접미사(| 코스나스 | 코스나스): sitemap=${report.sitemap.doubleSuffixSitemap.length}, nonSitemap=${report.nonSitemap.doubleSuffixNonSitemap.length}`,
  );
  for (const item of report.nonSitemap.doubleSuffixNonSitemap) {
    console.log(`      * ${item.route}: ${item.title}`);
  }

  console.log("\n[2] 비사이트맵 페이지 색인 누수");
  console.log(
    `  - 비사이트맵 페이지 ${report.nonSitemap.total}개 중 noindex=${report.nonSitemap.noindexCount}, 색인 허용 누수=${report.nonSitemap.indexableLeaks.length}`,
  );
  for (const leak of report.nonSitemap.indexableLeaks) {
    console.log(`      * ${leak.route} (robots="${leak.robots || "default"}"${leak.isEmptyBrief ? ", 빈 /brief" : ""})`);
  }

  console.log("\n[3] robots.txt 검증");
  console.log(
    `  - 전체 차단(*=${report.robots.blocksAllWildcard}, Googlebot=${report.robots.blocksAllGooglebot}), Sitemap=${report.robots.hasSitemap ? report.robots.sitemaps.join(", ") : "MISSING"}`,
  );
  console.log(`  - /api/ 차단=${report.robots.disallowsApi}, /lab/ 차단=${report.robots.disallowsLab}`);

  console.log("\n[4] 내부 링크 그래프");
  console.log(`  - 고아 페이지(0 incoming): ${report.linkGraph.orphans.length} (${report.linkGraph.orphans.join(", ") || "없음"})`);
  console.log(`  - 유입 1건 페이지: ${report.linkGraph.lowIncoming.length} (${report.linkGraph.lowIncoming.join(", ") || "없음"})`);
  console.log(
    `  - 홈(/) 링크: 내부 고유 ${report.linkGraph.home.internalUniqueCount}개(총 ${report.linkGraph.home.internalTotalCount}), 외부 고유 ${report.linkGraph.home.externalUniqueCount}개`,
  );
  console.log(
    `  - 홈(/) -> /night 직접 <a href="/night">: ${report.linkGraph.home.directLinksToNight}건 (전체 사이트맵 -> /night 유입: ${report.linkGraph.nightIncomingCount}개 페이지)`,
  );

  if (report.similarity) {
    const sim = report.similarity;
    console.log("\n[5] 본문 5어절 유사도 (/ vs /night)");
    console.log(`  - 본문 글자 수: home=${sim.homeChars}자 (${sim.homeTokens}토큰), night=${sim.nightChars}자 (${sim.nightTokens}토큰)`);
    console.log(
      `  - 5어절 shingle: home=${sim.homeShingles}, night=${sim.nightShingles}, common=${sim.common} (homeOverlap=${sim.homeOverlapPct}%, nightOverlap=${sim.nightOverlapPct}%)`,
    );
  }

  console.log("\n[6] 초기 HTML [data-snap] 및 대기 상태(…)");
  console.log(
    `  - 대상 페이지 ${report.initialHtml.totalTargetPages}개: [data-snap] ${report.initialHtml.totalSnapElements}개(대기=${report.initialHtml.placeholderSnapElements}), "…" 요소 총 ${report.initialHtml.totalEllipsisElements}개`,
  );
  for (const p of report.initialHtml.pages) {
    const snapDesc = p.snapElements
      .map((el) => {
        const parts = Object.entries(el.attrs).map(([k, v]) => `${k}=${v}`);
        return `[${parts.join(" ")}]`;
      })
      .join(", ");
    const pc = p.placeholderCounts;
    const pcSummary = Object.entries(pc)
      .filter(([, count]) => count > 0)
      .map(([k, count]) => `${k}:${count}`)
      .join(", ");
    console.log(
      `      * ${p.route}: snap=${p.snapCount} ${snapDesc || "(none)"} | …=${p.ellipsisElementCount} (${pcSummary || "없음"})`,
    );
  }

  console.log("\n[7] 사이트맵 lastmod 정합성");
  console.log(`  - 홈 URL: ${report.lastmod.homeUrl} (끝 슬래시=${report.lastmod.homeHasTrailingSlash ? "YES" : "NO"})`);
  console.log(`  - lastmod 누락: ${report.lastmod.missingCount}개`);
  console.log("  - 동일 lastmod 일괄 그룹(>=5 URLs):");
  for (const g of report.lastmod.bulkSameDateGroups) {
    console.log(`      * ${g.group}: ${g.count}개 모두 ${g.lastmod}`);
  }

  console.log(`\n=== 결과: ERRORS=${s.errorCount}, WARNINGS=${s.warningCount} ===`);
  if (report.errors.length > 0) {
    console.log("Errors:");
    for (const err of report.errors) console.log(`  [ERROR] ${err}`);
  }
  if (report.warnings.length > 0) {
    console.log("Warnings:");
    for (const warn of report.warnings) console.log(`  [WARN] ${warn}`);
  }
}

const opts = parseArgs(process.argv.slice(2));
const report = runAudit(opts.appDir);
printReport(report);

if (opts.jsonPath) {
  const dir = path.dirname(opts.jsonPath);
  if (dir && dir !== ".") mkdirSync(dir, { recursive: true });
  writeFileSync(opts.jsonPath, JSON.stringify(report, null, 2) + "\n", "utf8");
  console.log(`\nJSON 저장 완료: ${opts.jsonPath}`);
}

if (opts.strict && report.errors.length > 0) {
  process.exit(1);
}
