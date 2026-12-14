import { DurableObject } from "cloudflare:workers";
import {
  WALL_HIDE_REPORTS,
  WALL_DEPTH,
  WALL_ENABLED,
  WALL_SHOW,
  WALL_SHOW_FULL,
  checkWallText,
  isThumb,
  isVoterId,
  nickFromBytes,
  wallDay,
  wallLimit,
  type WallAction,
  type WallPost,
  type WallState,
} from "../src/lib/wall";
import { isAdmin } from "./chat-room";

/**
 * 첫 화면 '오늘의 한마디'(글·좋아요·댓글 3단). 신고·차단 버튼은 2026-12-08 SK 결정으로 화면에서 뺐다(서버 처리는 남김). 웹소켓 없이 화면이 1분마다 GET으로 받아 간다.
 * 글은 날마다 비우지 않고 쌓아 최근 글부터 보인다(2026-12-07 SK, 그 전에는 아침 8시에 비우고 이틀 뒤 지웠다). 글쓴이는 브라우저 익명 번호에서 만든 고정 한글 닉네임으로 보이고,
 * IP는 저장하지 않고 도배를 막는 그날의 해시 꼬리표(화면에는 안 보임)만 쓴다.
 * 운영자 키(채팅과 같은 키)로는 쓰기 제한 없이 쓰고, 글을 지우거나 그 꼬리표를 그날 막을 수 있다.
 */
async function tagOf(ip: string, now: number) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`kosnas-wall:${wallDay(now)}:${ip}`));
  return Array.from(new Uint8Array(buf).slice(0, 2), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** 익명 번호(브라우저) → 저장용 해시와 고정 닉네임. 번호 자체는 글에 남기지 않는다 */
async function whoOf(voter: string) {
  const b = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`kosnas-wall-who:${voter}`)));
  return { who: Array.from(b.slice(0, 8), (x) => x.toString(16).padStart(2, "0")).join(""), nick: nickFromBytes(b.slice(8, 12)) };
}

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

type Row = { id: number; at: number; nick: string; who: string; text: string; up: number; down: number; mine: number | null; parent: number | null; depth: number };

export class WallRoom extends DurableObject {
  constructor(ctx: DurableObjectState, env: Cloudflare.Env) {
    super(ctx, env);
    ctx.storage.sql.exec(
      `CREATE TABLE IF NOT EXISTS post (id INTEGER PRIMARY KEY AUTOINCREMENT, day TEXT NOT NULL, at INTEGER NOT NULL, tag TEXT NOT NULL,
         who TEXT NOT NULL, nick TEXT NOT NULL, text TEXT NOT NULL, hidden INTEGER NOT NULL DEFAULT 0);
       CREATE INDEX IF NOT EXISTS post_day ON post (day, hidden, id);
       CREATE TABLE IF NOT EXISTS thumb (post_id INTEGER NOT NULL, voter TEXT NOT NULL, tag TEXT NOT NULL, v INTEGER NOT NULL,
         PRIMARY KEY (post_id, voter));
       CREATE TABLE IF NOT EXISTS report (post_id INTEGER NOT NULL, tag TEXT NOT NULL, PRIMARY KEY (post_id, tag));
       CREATE TABLE IF NOT EXISTS ban (tag TEXT NOT NULL, who TEXT NOT NULL, day TEXT NOT NULL, PRIMARY KEY (tag, who, day));`,
    );
    // 댓글(2026-12-08): parent = 단 글, root = 맨 위 글, depth = 깊이. 예전 표에는 열을 더한다
    const cols = ctx.storage.sql.exec<{ name: string }>(`PRAGMA table_info(post)`).toArray().map((c) => c.name);
    if (!cols.includes("parent")) ctx.storage.sql.exec(`ALTER TABLE post ADD COLUMN parent INTEGER`);
    if (!cols.includes("root")) ctx.storage.sql.exec(`ALTER TABLE post ADD COLUMN root INTEGER`);
    if (!cols.includes("depth")) ctx.storage.sql.exec(`ALTER TABLE post ADD COLUMN depth INTEGER NOT NULL DEFAULT 0`);
    ctx.storage.sql.exec(`CREATE INDEX IF NOT EXISTS post_root ON post (root, hidden, id)`);
  }

  private async state(now: number, voter: string | null, limit = WALL_SHOW): Promise<WallState> {
    const sql = this.ctx.storage.sql;
    const day = wallDay(now);
    const cols = `p.id, p.at, p.nick, p.who, p.text, p.parent, p.depth,
           (SELECT COUNT(*) FROM thumb t WHERE t.post_id = p.id AND t.v = 1) AS up,
           (SELECT COUNT(*) FROM thumb t WHERE t.post_id = p.id AND t.v = -1) AS down,
           (SELECT v FROM thumb t WHERE t.post_id = p.id AND t.voter = ?) AS mine`;
    const rows = sql
      .exec<Row>(`SELECT ${cols} FROM post p WHERE p.hidden = 0 AND p.parent IS NULL ORDER BY p.id DESC LIMIT ?`, voter ?? "", limit)
      .toArray();
    const ids = rows.map((r) => r.id);
    const replyRows = ids.length
      ? sql
          .exec<Row>(
            `SELECT ${cols} FROM post p WHERE p.hidden = 0 AND p.root IN (${ids.map(() => "?").join(",")}) ORDER BY p.id`,
            voter ?? "",
            ...ids,
          )
          .toArray()
      : [];
    const total = sql.exec<{ n: number }>(`SELECT COUNT(*) AS n FROM post WHERE hidden = 0 AND parent IS NULL`).one().n;
    const me = voter ? await whoOf(voter) : null;
    const toPost = (r: Row): WallPost => ({
      id: r.id,
      at: r.at,
      nick: r.nick,
      own: r.who === me?.who,
      text: r.text,
      up: r.up,
      down: r.down,
      mine: r.mine === 1 ? 1 : r.mine === -1 ? -1 : 0,
      parent: r.parent ?? null,
      depth: r.depth ?? 0,
    });
    const posts = rows.map(toPost);
    const replies = replyRows.map(toPost);
    return { day, total, posts, replies, me: me?.nick ?? null };
  }

  /** 지난 차단을 지운다(글은 쌓아 둔다 — 2026-12-07 SK) */
  private sweep(now: number) {
    const sql = this.ctx.storage.sql;
    sql.exec(`DELETE FROM ban WHERE day < ?`, wallDay(now));
  }

  async fetch(req: Request) {
    const now = Date.now();
    const tag = await tagOf(req.headers.get("CF-Connecting-IP") ?? "", now);
    const url = new URL(req.url);
    // n=full: 전용 페이지(/talk)용으로 더 많이(쓰기·좋아요 뒤의 답도 같은 수)
    const limit = url.searchParams.get("n") === "full" ? WALL_SHOW_FULL : WALL_SHOW;
    if (req.method === "GET") {
      const v = url.searchParams.get("voter");
      return json(await this.state(now, isVoterId(v) ? v : null, limit));
    }
    if (req.method !== "POST") return new Response("method", { status: 405 });
    let a: WallAction;
    try {
      a = await req.json();
    } catch {
      return json({ error: "잘못된 요청" }, 400);
    }
    // 꺼져 있으면(WALL_ENABLED) 운영자 키 없는 쓰기·좋아요·신고는 받지 않는다(2026-12-14 SK)
    if (!WALL_ENABLED && a?.type !== "admin" && !(a?.type === "post" && (await isAdmin(a.key)))) {
      return json({ error: "지금은 쓸 수 없습니다" }, 403);
    }
    const sql = this.ctx.storage.sql;
    const day = wallDay(now);
    const voter = "voter" in a && isVoterId(a.voter) ? a.voter : null;

    if (a?.type === "post") {
      if (!voter) return json({ error: "잘못된 요청" }, 400);
      const { who, nick } = await whoOf(voter);
      const admin = await isAdmin(a.key);
      // 댓글: 단 글이 살아 있어야 한다. 너무 깊으면 그 글과 같은 깊이(같은 부모)에 붙인다
      let parent: number | null = null;
      let root: number | null = null;
      let depth = 0;
      if (a.parent != null) {
        const q = sql
          .exec<{ id: number; parent: number | null; root: number | null; depth: number }>(`SELECT id, parent, root, depth FROM post WHERE id = ? AND hidden = 0`, Number(a.parent))
          .toArray()[0];
        if (!q) return json({ error: "지워진 글에는 댓글을 달 수 없어요." }, 404);
        root = q.root ?? q.id;
        if (q.depth >= WALL_DEPTH) {
          parent = q.parent;
          depth = q.depth;
        } else {
          parent = q.id;
          depth = q.depth + 1;
        }
      }
      if (!admin) {
        if (sql.exec(`SELECT 1 FROM ban WHERE (tag = ? OR who = ?) AND day = ?`, tag, who, day).toArray().length) return json({ error: "운영 정책 위반으로 오늘은 글쓰기가 제한됐어요." }, 403);
        const times = sql
          .exec<{ at: number }>(`SELECT at FROM post WHERE day = ? AND tag = ? AND (parent IS NULL) = ?`, day, tag, parent == null ? 1 : 0)
          .toArray()
          .map((r) => r.at);
        const slow = wallLimit(times, now, parent != null);
        if (slow) return json({ error: slow }, 429);
      }
      const c = checkWallText(a.text);
      if (!c.ok) return json({ error: c.why }, 400);
      sql.exec(
        `INSERT INTO post (day, at, tag, who, nick, text, parent, root, depth) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        day, now, tag, who, nick, c.text, parent, root, depth,
      );
      this.sweep(now);
      return json(await this.state(now, voter, limit));
    }

    if (a?.type === "thumb" && typeof a.id === "number" && voter && isThumb(a.v)) {
      const p = sql.exec<{ tag: string }>(`SELECT tag FROM post WHERE id = ? AND hidden = 0`, a.id).toArray()[0];
      if (!p) return json({ error: "지금은 누를 수 없는 글이에요." }, 404);
      if (a.v === 0) sql.exec(`DELETE FROM thumb WHERE post_id = ? AND voter = ?`, a.id, voter);
      else {
        // 한 곳(꼬리표)에서 브라우저를 바꿔 가며 누르는 것을 막는다: 글 하나에 꼬리표당 3표까지
        const had = sql.exec(`SELECT 1 FROM thumb WHERE post_id = ? AND voter = ?`, a.id, voter).toArray().length > 0;
        const n = sql.exec<{ n: number }>(`SELECT COUNT(*) AS n FROM thumb WHERE post_id = ? AND tag = ?`, a.id, tag).one().n;
        if (!had && n >= 3) return json({ error: "이미 눌렀어요." }, 429);
        sql.exec(`INSERT OR REPLACE INTO thumb (post_id, voter, tag, v) VALUES (?, ?, ?, ?)`, a.id, voter, tag, a.v);
      }
      return json(await this.state(now, voter, limit));
    }

    if (a?.type === "report" && typeof a.id === "number") {
      const p = sql.exec<{ tag: string; who: string }>(`SELECT tag, who FROM post WHERE id = ? AND hidden = 0`, a.id).toArray()[0];
      const me = voter ? (await whoOf(voter)).who : "";
      if (p && p.tag !== tag && p.who !== me) {
        sql.exec(`INSERT OR IGNORE INTO report (post_id, tag) VALUES (?, ?)`, a.id, tag);
        const n = sql.exec<{ n: number }>(`SELECT COUNT(*) AS n FROM report WHERE post_id = ?`, a.id).one().n;
        if (n >= WALL_HIDE_REPORTS) sql.exec(`UPDATE post SET hidden = 1 WHERE id = ?`, a.id);
      }
      return json(await this.state(now, voter, limit));
    }

    if (a?.type === "admin" && typeof a.id === "number") {
      if (!(await isAdmin(a.key))) return json({ error: "운영자 키가 맞지 않아요." }, 403);
      const p = sql.exec<{ tag: string; who: string; day: string }>(`SELECT tag, who, day FROM post WHERE id = ?`, a.id).toArray()[0];
      if (p) {
        if (a.action === "ban") {
          // 그날 그 곳(IP 꼬리표)과 그 브라우저(닉네임)를 함께 막는다
          sql.exec(`INSERT OR IGNORE INTO ban (tag, who, day) VALUES (?, ?, ?)`, p.tag, p.who, p.day);
          sql.exec(`UPDATE post SET hidden = 1 WHERE (tag = ? OR who = ?) AND day = ?`, p.tag, p.who, p.day);
        } else sql.exec(`UPDATE post SET hidden = 1 WHERE id = ?`, a.id);
      }
      return json(await this.state(now, voter, limit));
    }

    return json({ error: "잘못된 요청" }, 400);
  }
}
