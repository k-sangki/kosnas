"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { Fold } from "./Fold";
import { WALL_MAX, type Thumb, type WallAction, type WallPost, type WallState } from "@/lib/wall";

/**
 * 첫 화면 '오늘의 한 줄' 담벼락. 가입 없이 60자 한 줄, 아침 8시에 비워지고 최근 30개만 보인다. 글마다 👍👎 숫자와 신고.
 * 글은 화면에서 따로 받아 오므로(서버 렌더 없음) 검색 로봇이 보는 페이지 내용에는 남이 쓴 글이 들어가지 않는다.
 * 캡처에는 들어가지 않는다.
 */
/** 애드센스 승인 전까지 꺼 둔다(2026-11-17 SK). 꺼져 있어도 운영자 키가 있는 브라우저에는 보인다 */
export const WALL_ENABLED = true;

/** 투표함과 같은 브라우저 익명 번호를 쓴다 */
const VOTER_KEY = "kosnas:poll:voter";
/** 운영자 키(채팅과 같다. https://kosnas.com/?chatadmin=<키> 로 한 번 열면 저장된다) */
/** 입력 칸 안내 문구 — 열 때마다 하나 골라 보인다(SK 2026-12-08: 가볍게, 순화한 문구). 서버 그림은 첫 문구. */
const HINTS = [
  "오를까요, 내릴까요? 한 줄로 남겨 주세요",
  "오늘 계좌 기분을 한 줄로 표현한다면?",
  "버틸까, 팔까… 그것이 문제로다",
  "오늘 장, 세 줄 요약 말고 한 줄로",
  "내일 시초가 예상 한 줄 (맞으면 자랑하기)",
  "평단은 비밀, 기분만 한 줄",
  "익절은 언제나 옳다. 오늘 한마디는?",
  "개미 1의 한마디를 남겨 주세요",
];
const pickHint = HINTS[Math.floor(Math.random() * HINTS.length)];
const readHint = () => pickHint;
const serverHint = () => HINTS[0];

const ADMIN_KEY = "kosnas:chat:admin";
const REFRESH_MS = 60_000;

function voterId() {
  try {
    let v = localStorage.getItem(VOTER_KEY);
    if (!v) {
      v = crypto.randomUUID();
      localStorage.setItem(VOTER_KEY, v);
    }
    return v;
  } catch {
    return "";
  }
}

function readAdmin() {
  try {
    const u = new URL(location.href);
    const k = u.searchParams.get("chatadmin");
    if (k != null) {
      if (k === "off" || !k) localStorage.removeItem(ADMIN_KEY);
      else localStorage.setItem(ADMIN_KEY, k);
    }
    return localStorage.getItem(ADMIN_KEY) ?? "";
  } catch {
    return "";
  }
}
const noop = () => () => {};

function ago(at: number, now: number) {
  const m = Math.max(0, Math.floor((now - at) / 60_000));
  if (m < 1) return "방금";
  if (m < 60) return `${m}분 전`;
  return `${Math.floor(m / 60)}시간 전`;
}

/** full: 전용 페이지(/talk) — 글을 더 많이 보이고 '더 보기' 링크가 없다 */
export function Wall({ full = false }: { full?: boolean }) {
  const admin = useSyncExternalStore(noop, readAdmin, () => "");
  if (!WALL_ENABLED && !admin) return null;
  return <WallCard admin={admin} full={full} />;
}

function WallCard({ admin, full }: { admin: string; full: boolean }) {
  const [s, setS] = useState<WallState | null>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const hint = useSyncExternalStore(noop, readHint, serverHint);
  const [busy, setBusy] = useState(false);
  const [replyTo, setReplyTo] = useState<number | null>(null);
  const [reply, setReply] = useState("");
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/wall?voter=${encodeURIComponent(voterId())}${full ? "&n=full" : ""}`, { cache: "no-store" });
      if (r.ok) setS(await r.json());
    } catch {}
    setNow(Date.now());
  }, [full]);

  useEffect(() => {
    const first = setTimeout(load, 0);
    const t = setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, REFRESH_MS);
    const onShow = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onShow);
    return () => {
      clearTimeout(first);
      clearInterval(t);
      document.removeEventListener("visibilitychange", onShow);
    };
  }, [load]);

  useEffect(() => {
    if (!error) return;
    const t = setTimeout(() => setError(""), 4000);
    return () => clearTimeout(t);
  }, [error]);

  const send = async (a: WallAction) => {
    const r = await fetch(`/api/wall${full ? "?n=full" : ""}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(a) }).catch(() => null);
    if (!r) {
      setError("연결이 끊겼어요. 잠시 뒤에 다시 해 주세요.");
      return false;
    }
    const body = (await r.json().catch(() => null)) as (WallState & { error?: string }) | null;
    if (!r.ok || !body || body.error) {
      setError(body?.error ?? "잠시 뒤에 다시 해 주세요.");
      return false;
    }
    setS(body);
    return true;
  };

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true);
    if (await send({ type: "post", text, voter: voterId(), ...(admin ? { key: admin } : {}) })) setText("");
    setBusy(false);
  };

  const submitReply = async (ev: React.FormEvent, parent: number) => {
    ev.preventDefault();
    if (!reply.trim() || busy) return;
    setBusy(true);
    if (await send({ type: "post", text: reply, voter: voterId(), parent, ...(admin ? { key: admin } : {}) })) {
      setReply("");
      setReplyTo(null);
    }
    setBusy(false);
  };

  const thumb = (p: WallPost, v: Exclude<Thumb, 0>) => {
    const next: Thumb = p.mine === v ? 0 : v;
    // 먼저 화면에 반영하고 서버 답으로 맞춘다
    const bump = (x: WallPost) =>
      x.id !== p.id
        ? x
        : {
            ...x,
            mine: next,
            up: x.up - (x.mine === 1 ? 1 : 0) + (next === 1 ? 1 : 0),
            down: x.down - (x.mine === -1 ? 1 : 0) + (next === -1 ? 1 : 0),
          };
    setS((cur) => cur && { ...cur, posts: cur.posts.map(bump), replies: (cur.replies ?? []).map(bump) });
    send({ type: "thumb", id: p.id, voter: voterId(), v: next }).then((ok) => {
      if (!ok) load();
    });
  };

  const len = Array.from(text).length;

  // 댓글은 parent로 이어 붙인다(오래된 것부터). 깊이는 서버가 3단까지로 맞춘다
  const kids = new Map<number, WallPost[]>();
  for (const r of s?.replies ?? []) {
    if (r.parent == null) continue;
    const list = kids.get(r.parent) ?? [];
    list.push(r);
    kids.set(r.parent, list);
  }

  // 신고·차단 버튼은 없다(2026-12-08 SK). 삭제는 운영자에게만 보인다
  // 함수로 그린다(안에서 컴포넌트를 만들면 글자 칠 때마다 다시 만들어져 입력 칸이 초점을 잃는다)
  const item = (p: WallPost) => {
    const sub = kids.get(p.id) ?? [];
    return (
      <li key={p.id} className={p.depth ? "wall-item wall-reply" : "wall-item"}>
        <span className="wall-tag">
          {p.nick}
          {p.own && <em className="wall-mine"> · 내 글</em>}
        </span>
        <p className="wall-text">
          {p.text}
          <small>{ago(p.at, now)}</small>
        </p>
        <div className="wall-actions">
          {/* 좋아요(하트)만 — 싫어요는 뺐다(2026-12-07 SK) */}
          <button type="button" className={`wall-thumb${p.mine === 1 ? " on up" : ""}`} aria-pressed={p.mine === 1} aria-label="좋아요" onClick={() => thumb(p, 1)}>
            {p.mine === 1 ? "♥" : "♡"} <b>{p.up}</b>
          </button>
          <button
            type="button"
            className="wall-reply-btn"
            onClick={() => {
              setReplyTo(replyTo === p.id ? null : p.id);
              setReply("");
            }}
          >
            {replyTo === p.id ? "닫기" : sub.length ? `댓글 ${sub.length}` : "댓글"}
          </button>
          {admin && (
            <button type="button" className="wall-report chat-admin" onClick={() => send({ type: "admin", id: p.id, key: admin, action: "delete" })}>
              삭제
            </button>
          )}
        </div>
        {replyTo === p.id && (
          <form className="wall-form wall-reply-form" onSubmit={(e) => submitReply(e, p.id)}>
            <input value={reply} maxLength={WALL_MAX} onChange={(e) => setReply(e.target.value)} placeholder={`${p.nick}님에게 댓글`} aria-label="댓글" autoFocus />
            <button type="submit" disabled={!reply.trim() || busy}>
              달기
            </button>
          </form>
        )}
        {sub.length > 0 && (
          <ul className="wall-list wall-sub">
            {sub.map(item)}
          </ul>
        )}
      </li>
    );
  };

  return (
    <section className="card wall no-capture" aria-label="오늘의 한마디">
      {/* 제목은 화면에 두지 않는다(2026-12-07 SK). 읽기 도구용 제목만 */}
      <h2 className="sr-only">오늘의 한마디</h2>
      {!WALL_ENABLED && <p className="chat-admin-note">운영자에게만 보임</p>}
      <form className="wall-form" onSubmit={submit}>
        <input
          value={text}
          maxLength={WALL_MAX}
          onChange={(e) => setText(e.target.value)}
          placeholder={hint}
          aria-label="한 줄"
        />
        {/* 글자 수는 거의 다 찼을 때만 보인다(2026-12-07 SK: 설명 줄 없이) */}
        {len > WALL_MAX - 10 && (
          <span className="wall-count">
            {len}/{WALL_MAX}
          </span>
        )}
        <button type="submit" disabled={!text.trim() || busy}>
          남기기
        </button>
      </form>
      {s?.me && <p className="muted wall-me">내 닉네임 · {s.me}</p>}
      {error && (
        <p className="chat-error" role="alert">
          {error}
        </p>
      )}
      <div className="wall-head">
        <span>{s ? `${s.total}개` : ""}</span>
        {s && s.total > s.posts.length && !full && (
          <Link className="wall-more" href="/talk">
            더 보기 ›
          </Link>
        )}
      </div>
      {s && s.posts.length === 0 && <p className="muted wall-empty">아직 남긴 글이 없어요. 첫 한마디를 남겨 보세요.</p>}
      {!s && <p className="muted wall-empty">불러오는 중…</p>}
      <ul className="wall-list">
        {s?.posts.map(item)}
      </ul>
      <Fold small title="이용 규칙">
        <p className="muted small-note">
        누구나 보는 익명 한마디예요. 욕설은 가려지고 링크·연락처·종목 추천·단톡방 홍보는 올릴 수 없으며, 규칙에 어긋난 글은 운영자가 지웁니다. 닉네임은 이 브라우저에 고정으로 붙고, IP는 저장하지
        않아요. 투자 판단은 본인 몫이에요.
        </p>
      </Fold>
    </section>
  );
}
