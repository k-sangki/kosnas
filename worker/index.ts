/**
 * Workers 진입점. 채팅 웹소켓(/api/chat)은 채팅방, 투표(/api/poll)는 투표함, 한 줄 담벼락(/api/wall)은 담벼락(모두 Durable Object)으로 보내고
 * 나머지는 OpenNext(Next.js)가 받는다.
 * .open-next/worker.js 는 빌드 때 생긴다.
 *
 * 무료 요금제의 요청당 CPU 10ms 안에 들도록 Next.js를 되도록 거치지 않는다(2026-10-24, P50 83ms였다):
 * - /api/night·/api/us 는 여기서 바로 처리한다(엣지 캐시 적중이면 1ms 안팎).
 * - 페이지는 모두 빌드 때 만든 정적 페이지라, Next.js가 한 번 만든 응답(HTML·RSC)을 배포 버전별로 엣지 캐시에 담아 다시 쓴다.
 * - www·http 는 Next.js 대신 여기서 https://kosnas.com 으로 한 번에 보낸다(검색엔진이 http 주소를 따로 모으지 않게).
 */
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore 빌드 산출물
import handler from "../.open-next/worker.js";
import { nightGET, type FxSnap, type FxStore } from "../src/lib/night-api";
import type { NightData } from "../src/lib/night";
import { nightImage, pollImage } from "../src/lib/og-image";
import type { PollState } from "../src/lib/poll";
import { usGET } from "../src/lib/us-api";
import { usStocksGET } from "../src/lib/us-stocks-api";
import { econGET } from "../src/lib/econ-api";
import { snapFor, snapNeeds } from "../src/lib/snapshot";
import briefLatest from "../src/data/brief-latest.json";
import type { UsData } from "../src/lib/us";
import { ChatRoom } from "./chat-room";
import { PollRoom } from "./poll-room";
import { NightRecord } from "./night-record";
import { WallRoom } from "./wall-room";

type Env = {
  CHAT: DurableObjectNamespace<ChatRoom>;
  POLL: DurableObjectNamespace<PollRoom>;
  RECORD: DurableObjectNamespace<NightRecord>;
  WALL: DurableObjectNamespace<WallRoom>;
  CF_VERSION_METADATA?: { id: string };
  /** kosnas 저장소 Actions 쓰기만 되는 GitHub 토큰(wrangler secret). 없으면 예약 작업이 아무것도 하지 않는다 */
  GH_DISPATCH_TOKEN?: string;
};

export { ChatRoom, PollRoom, NightRecord, WallRoom };

/** NightRecord DO에 저장된 평일 09:00·15:30 KST xyz:KRW 오라클 스냅샷을 읽고 보조 저장한다 */
function fxStoreOf(env: Env): FxStore {
  const stub = () => env.RECORD.get(env.RECORD.idFromName("main"));
  return {
    async read({ closeDay, atCloseDay, atOpenDay }) {
      const u = new URL("https://kosnas.com/__fx");
      u.searchParams.set("closeDay", closeDay);
      u.searchParams.set("atCloseDay", atCloseDay);
      if (atOpenDay) u.searchParams.set("atOpenDay", atOpenDay);
      const r = await stub().fetch(new Request(u.toString()));
      return r.ok ? ((await r.json()) as FxSnap) : null;
    },
    async save(day, slot, rate) {
      await stub().fetch(
        new Request("https://kosnas.com/__fx", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ day, slot, rate }),
        }),
      );
    },
  };
}

/** /api/night-record: 기록 요약. 엣지에 2분 담는다 */
async function recordGET(req: Request, env: Env) {
  const cache = (globalThis as unknown as { caches?: { default?: Cache } }).caches?.default;
  const key = new Request(new URL("/api/night-record", req.url).toString());
  const hit = await cache?.match(key).catch(() => undefined);
  if (hit) return hit;
  const r = await env.RECORD.get(env.RECORD.idFromName("main")).fetch(new Request(key.url));
  const res = new Response(r.body, r);
  res.headers.set("Cache-Control", "public, max-age=120");
  if (r.ok) await cache?.put(key, res.clone()).catch(() => undefined);
  return res;
}

/** 국장 시세 수집 워크플로를 건다(wrangler.jsonc triggers.crons). 이미 받은 날이면 그 작업은 금방 끝난다 */
async function dispatchCollectKr(env: Env) {
  if (!env.GH_DISPATCH_TOKEN) return console.log("GH_DISPATCH_TOKEN 없음 — 국장 시세 수집을 걸지 않음");
  const res = await fetch("https://api.github.com/repos/k-sangki/kosnas/actions/workflows/collect-kr.yml/dispatches", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.GH_DISPATCH_TOKEN}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "kosnas-worker",
    },
    body: JSON.stringify({ ref: "main" }),
  });
  if (!res.ok) throw new Error(`collect-kr 실행 실패 ${res.status}: ${(await res.text()).slice(0, 300)}`);
  console.log("collect-kr 실행을 걸었습니다");
}

/** 페이지 응답을 엣지에 두는 시간. 배포마다 키가 바뀌므로 자료 갱신(재배포)은 바로 보인다 */
const PAGE_TTL = 24 * 3600;
/** Next.js가 같은 주소에 다른 응답(RSC·프리페치)을 내는 요청 머리 */
const NEXT_HEADERS = ["rsc", "next-router-prefetch", "next-router-segment-prefetch", "next-router-state-tree", "next-url"];

async function hex(text: string) {
  const buf = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** 공유 링크에 붙는 꼬리(카톡 미리보기 캐시를 피하는 t, 유입 표시 utm_*). 페이지 캐시 키에서는 뺀다 */
const isShareParam = (k: string) => k === "t" || k.startsWith("utm_");

async function pageKey(req: Request, version: string) {
  const u = new URL(req.url);
  for (const k of [...u.searchParams.keys()]) if (isShareParam(k)) u.searchParams.delete(k);
  u.searchParams.set("__v", version);
  const vary = NEXT_HEADERS.map((h) => `${h}:${req.headers.get(h) ?? ""}`).join("\n");
  if (NEXT_HEADERS.some((h) => req.headers.has(h))) u.searchParams.set("__h", await hex(vary));
  return new Request(u.toString());
}

/** 정적 페이지(HTML·RSC)와 없는 주소(404)만 담는다. 쿠키를 심는 응답은 담지 않는다 */
function cacheable(res: Response) {
  if (res.status !== 200 && res.status !== 404) return false;
  if (res.headers.has("set-cookie")) return false;
  const type = res.headers.get("content-type") ?? "";
  return type.startsWith("text/html") || type.startsWith("text/x-component");
}

/** 미리보기 그림 주소를 5분마다 바꾼다(카톡은 같은 그림 주소를 오래 기억한다) */
const slot = () => Math.floor(Date.now() / 300_000).toString(36);

/**
 * 링크 미리보기 그림을 그 순간의 값으로: 첫 화면·야간 페이지는 야간 추정, 한 표 공유 링크(utm_source=poll_ask)는 투표.
 * 페이지 자체는 정적이라 Worker가 내보낼 때 og:image·twitter:image 주소만 바꾼다.
 */
function withLiveOg(req: Request, res: Response) {
  if (!(res.headers.get("content-type") ?? "").startsWith("text/html") || res.status !== 200) return res;
  const u = new URL(req.url);
  const kind = u.pathname === "/" && u.searchParams.get("utm_source") === "poll_ask" ? "poll" : u.pathname === "/" || u.pathname === "/night" ? "night" : null;
  if (!kind) return res;
  const img = `${u.origin}/og/${kind}.png?t=${slot()}`;
  const set = { element: (el: Element) => void el.setAttribute("content", img) };
  return new HTMLRewriter().on('meta[property="og:image"]', set).on('meta[name="twitter:image"]', set).transform(res);
}

const OG_TTL = { night: 300, poll: 120 };

/** /og/night.png·/og/poll.png. 같은 주소(t)는 엣지 캐시로 한 번만 그린다. 자료를 못 받으면 기본 그림으로 */
async function ogImage(req: Request, env: Env, kind: "night" | "poll") {
  const cache = (globalThis as unknown as { caches?: { default?: Cache } }).caches?.default;
  const key = new Request(req.url);
  const hit = await cache?.match(key).catch(() => undefined);
  if (hit) return hit;
  const origin = new URL(req.url).origin;
  try {
    let png: Uint8Array;
    if (kind === "night") {
      const r = await nightGET(new Request(`${origin}/api/night`), fxStoreOf(env));
      if (!r.ok) throw new Error(`night ${r.status}`);
      png = await nightImage((await r.json()) as NightData);
    } else {
      const r = await env.POLL.get(env.POLL.idFromName("main")).fetch(new Request(`${origin}/api/poll`));
      if (!r.ok) throw new Error(`poll ${r.status}`);
      png = await pollImage((await r.json()) as PollState);
    }
    const res = new Response(png, { headers: { "content-type": "image/png", "Cache-Control": `public, max-age=${OG_TTL[kind]}` } });
    await cache?.put(key, res.clone()).catch(() => undefined);
    return res;
  } catch (e) {
    console.log("미리보기 그림 실패", String(e));
    return Response.redirect(`${origin}/og.png`, 302);
  }
}

/** 이 배포의 버전 id. 화면(UpdateWatcher)이 지금 열린 화면의 버전과 비교해 새 배포를 알아챈다 */
const versionOf = (env: Env) => env.CF_VERSION_METADATA?.id ?? "dev";

/** HTML 머리에 이 배포의 버전을 적는다(<meta name="kn-version">) */
function withVersion(res: Response, version: string) {
  if (!(res.headers.get("content-type") ?? "").startsWith("text/html")) return res;
  return new HTMLRewriter()
    .on("head", { element: (el) => void el.append(`<meta name="kn-version" content="${version.replace(/[^\w-]/g, "")}">`, { html: true }) })
    .transform(res);
}

async function page(req: Request, env: Env, ctx: ExecutionContext) {
  return withVersion(withLiveOg(req, await withSnapshot(req, await cachedPage(req, env, ctx), env)), versionOf(env));
}

/** 미리 넣는 값을 엣지에 두는 시간(초). 화면은 따로 실시간으로 받는다 */
const SNAP_TTL = 60;

/** /api/night·/api/us 를 읽어 JSON으로(엣지 캐시 적중이면 1ms 안팎). 실패하면 null */
async function readJson<T>(get: (r: Request) => Promise<Response>, url: string): Promise<T | null> {
  try {
    const r = await get(new Request(url));
    return r.ok ? ((await r.json()) as T) : null;
  } catch {
    return null;
  }
}

/**
 * 실시간 화면의 '불러오는 중…' 자리([data-snap])에 최근 값과 기준 시각을 넣는다(2026-11-25 외부 검색 진단: 검색 로봇·AI 검색이 값을 못 봤다).
 * 페이지 HTML 캐시는 그대로 두고 내보낼 때만 바꾼다. 자료(night·us)는 1분 엣지 캐시에 담아 페이지마다 다시 계산하지 않는다.
 * 자료를 못 받으면 원래 글자 그대로 둔다.
 */
async function withSnapshot(req: Request, res: Response, env: Env) {
  if (res.status !== 200 || !(res.headers.get("content-type") ?? "").startsWith("text/html")) return res;
  const u = new URL(req.url);
  const need = snapNeeds(u.pathname);
  if (!need) return res;
  const cache = (globalThis as unknown as { caches?: { default?: Cache } }).caches?.default;
  const key = new Request(`${u.origin}/__snap?n=${+need.night}&u=${+need.us}&t=${Math.floor(Date.now() / (SNAP_TTL * 1000))}`);
  type Snap = { night: NightData | null; us: UsData | null };
  let snap: Snap | null = null;
  const hit = await cache?.match(key).catch(() => undefined);
  if (hit) snap = (await hit.json().catch(() => null)) as Snap | null;
  if (!snap) {
    const fx = fxStoreOf(env);
    const [night, us] = await Promise.all([
      need.night ? readJson<NightData>((r) => nightGET(r, fx), `${u.origin}/api/night`) : null,
      need.us ? readJson<UsData>(usGET, `${u.origin}/api/us`) : null,
    ]);
    // 차트 점 같은 큰 배열은 빼고 담는다(한 줄 글자만 만든다)
    snap = {
      night: night && { ...night, points: [], inputs: night.inputs.map((i) => ({ ...i, spark: undefined, sparkT: undefined })), extra: night.extra && Object.fromEntries(Object.entries(night.extra).map(([k, v]) => [k, { ...v, spark: undefined, sparkT: undefined }])) },
      us: us && { ...us, points: [], inputs: [] },
    };
    if (night || us) await cache?.put(key, Response.json(snap, { headers: { "Cache-Control": `public, max-age=${SNAP_TTL}` } })).catch(() => undefined);
  }
  const s = snap;
  return new HTMLRewriter()
    .on("[data-snap]", {
      element(el) {
        try {
          const text = snapFor(el.getAttribute("data-snap") ?? "", (n) => el.getAttribute(n), s.night, s.us);
          if (text) el.setInnerContent(text);
        } catch (e) {
          console.log("미리 넣는 값 실패", String(e));
        }
      },
    })
    .transform(res);
}

async function cachedPage(req: Request, env: Env, ctx: ExecutionContext) {
  const cache = (globalThis as unknown as { caches?: { default?: Cache } }).caches?.default;
  if (!cache || req.method !== "GET") return handler.fetch(req, env, ctx) as Promise<Response>;
  const key = await pageKey(req, versionOf(env));
  const hit = await cache.match(key).catch(() => undefined);
  if (hit) {
    const out = new Response(hit.body, hit);
    out.headers.set("Cache-Control", hit.headers.get("x-kn-cc") ?? "public, max-age=0, must-revalidate");
    out.headers.delete("x-kn-cc");
    return noStaleHtml(out);
  }
  const res = (await handler.fetch(req, env, ctx)) as Response;
  if (cacheable(res)) {
    const copy = new Response(res.clone().body, res);
    copy.headers.set("x-kn-cc", res.headers.get("cache-control") ?? "public, max-age=0, must-revalidate");
    copy.headers.set("Cache-Control", `public, max-age=${PAGE_TTL}`);
    copy.headers.delete("vary");
    ctx.waitUntil(cache.put(key, copy).catch(() => undefined));
  }
  return noStaleHtml(res);
}

/**
 * 브라우저가 HTML을 제 캐시에서 그대로 꺼내 쓰지 못하게 한다(2026-12-22 SK: 새로고침해도 요약 카드가 안 바뀌고 앱을 완전히 꺼야 바뀜).
 * Next가 주는 s-maxage만 있는 머리는 브라우저가 어림 캐시로 오래 쓸 수 있다. 엣지 캐시(caches.default)는 그대로다.
 */
function noStaleHtml(res: Response) {
  if (!(res.headers.get("content-type") ?? "").startsWith("text/html")) return res;
  const out = new Response(res.body, res);
  out.headers.set("Cache-Control", "no-cache");
  return out;
}

const worker = {
  async fetch(req: Request, env: Env, ctx: ExecutionContext) {
    const url = new URL(req.url);
    // *.workers.dev 기본 주소도 같은 페이지를 내므로 구글이 복사본으로 모으지 않게 한 주소로 보낸다(2026-11-17 노출 급감 점검)
    if (
      url.hostname === "www.kosnas.com" ||
      url.hostname.endsWith(".workers.dev") ||
      (url.hostname === "kosnas.com" && url.protocol === "http:")
    ) {
      url.hostname = "kosnas.com";
      url.protocol = "https:";
      return Response.redirect(url.toString(), 301);
    }
    if (url.pathname === "/manifest.webmanifest") {
      // 앱 설치용 파일이라 검색 결과에 넣지 않는다
      const res = (await handler.fetch(req, env, ctx)) as Response;
      const out = new Response(res.body, res);
      out.headers.set("X-Robots-Tag", "noindex");
      return out;
    }
    if (url.pathname === "/api/version") {
      // 홈 화면 앱이 새 배포(코드·자료)를 알아채는 데 쓴다. 캐시하지 않는다
      return Response.json({ v: versionOf(env) }, { headers: { "Cache-Control": "no-store" } });
    }
    if (url.pathname === "/api/brief") {
      // 첫 화면 요약 카드가 열릴 때·앱으로 돌아올 때 최신 묶음을 다시 받는다(이 배포에 든 자료, 캐시하지 않는다)
      return Response.json(briefLatest, { headers: { "Cache-Control": "no-store" } });
    }
    if (url.pathname === "/api/night") return nightGET(req, fxStoreOf(env));
    if (url.pathname === "/og/night.png") return ogImage(req, env, "night");
    if (url.pathname === "/og/poll.png") return ogImage(req, env, "poll");
    if (url.pathname === "/api/us") return usGET(req);
    if (url.pathname === "/api/us-stocks") return usStocksGET(req);
    if (url.pathname === "/api/econ") return econGET(req);
    if (url.pathname === "/api/night-record") return recordGET(req, env);
    if (url.pathname === "/api/chat") {
      // 다른 사이트에서 붙지 못하게 같은 주소에서 연 웹소켓만 받는다
      let host = "";
      try {
        host = new URL(req.headers.get("Origin") ?? "").host;
      } catch {}
      if (host !== url.host) return new Response("forbidden", { status: 403 });
      return env.CHAT.get(env.CHAT.idFromName("main")).fetch(req);
    }
    if (url.pathname === "/api/poll") {
      // 표는 같은 주소의 화면에서 보낸 것만 받는다
      if (req.method === "POST") {
        let host = "";
        try {
          host = new URL(req.headers.get("Origin") ?? "").host;
        } catch {}
        if (host !== url.host) return new Response("forbidden", { status: 403 });
      }
      return env.POLL.get(env.POLL.idFromName("main")).fetch(req);
    }
    if (url.pathname === "/api/wall") {
      // '오늘의 한 줄' 담벼락. 쓰기·누르기는 같은 주소의 화면에서 보낸 것만 받는다
      if (req.method === "POST") {
        let host = "";
        try {
          host = new URL(req.headers.get("Origin") ?? "").host;
        } catch {}
        if (host !== url.host) return new Response("forbidden", { status: 403 });
      }
      return env.WALL.get(env.WALL.idFromName("main")).fetch(req);
    }
    return page(req, env, ctx);
  },
  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(dispatchCollectKr(env));
    // 장중 예약(13:20·14:00·14:40)에는 추정 적중 기록의 오늘 줄도 채운다(방문자가 먼저 채웠으면 아무것도 하지 않는다)
    ctx.waitUntil(env.RECORD.get(env.RECORD.idFromName("main")).fetch(new Request("https://kosnas.com/api/night-record?force")).then(() => undefined));
  },
};

export default worker;
