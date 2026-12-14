/**
 * 첫 화면 '오늘의 한 줄' 담벼락에서 서버(Durable Object)와 화면이 같이 쓰는 규칙.
 * 가입 없이 60자 한 줄, 글은 쌓이고 첫 화면엔 최근 10개. 글마다 좋아요와 댓글(댓글의 댓글까지 3단).
 * 신고·차단 버튼은 없다(2026-12-08 SK) — 운영자만 지운다.
 * 링크·연락처·욕설은 채팅 규칙(./chat)을 그대로 쓰고, 리딩방 홍보 말을 더 막는다.
 */
import { checkText, randomNick } from "./chat";

export const WALL_MAX = 60;
/** 첫 화면에 보이는 글 수(2026-12-07 SK: 30개는 많다 → 10개, 더 보려면 /talk) */
export const WALL_SHOW = 10;
/** 전용 페이지(/talk)에 보이는 글 수 */
export const WALL_SHOW_FULL = 100;
/** 하루가 바뀌는 시각(KST 시). 이 시각에 담벼락을 비운다 */
export const RESET_HOUR = 8;
/** 같은 사람(그날 꼬리표)이 다음 글을 쓰기까지 기다리는 시간과 하루에 쓸 수 있는 수 */
export const WALL_GAP_MS = 30_000;
export const WALL_PER_DAY = 10;
/** 댓글은 대화라 더 자주·많이 쓸 수 있다 */
export const WALL_REPLY_GAP_MS = 10_000;
export const WALL_REPLY_PER_DAY = 50;
/** 댓글 깊이: 1 = 글에 단 댓글, 3 = 댓글의 댓글의 댓글. 더 깊게 달면 같은 깊이에 붙는다 */
export const WALL_DEPTH = 3;
/** 서로 다른 사람의 신고가 이만큼 모이면 숨긴다 */
export const WALL_HIDE_REPORTS = 3;

export type Thumb = 1 | -1 | 0;

export type WallPost = {
  id: number;
  at: number;
  /** 브라우저마다 고정되는 한글 닉네임(익명 번호에서 만든다) */
  nick: string;
  /** 이 브라우저가 쓴 글 */
  own: boolean;
  text: string;
  up: number;
  down: number;
  /** 이 브라우저가 누른 쪽 */
  mine: Thumb;
  /** 댓글이면 단 글 번호, 글이면 null */
  parent: number | null;
  /** 0 = 글, 1~WALL_DEPTH = 댓글 깊이 */
  depth: number;
};

export type WallState = {
  /** 담벼락 날짜(아침 8시 기준 KST 날짜) */
  day: string;
  /** 오늘 남은(숨기지 않은) 글 수 */
  total: number;
  posts: WallPost[];
  /** 보이는 글들에 달린 댓글(오래된 것부터, parent로 이어 붙인다) */
  replies: WallPost[];
  /** 이 브라우저의 닉네임(익명 번호를 보냈을 때) */
  me: string | null;
};

/** 화면 → 서버(POST /api/wall) */
/**
 * 담벼락 켜기/끄기. 화면(Wall.tsx)과 서버(worker/wall-room.ts)가 함께 본다.
 * 2026-12-14 SK "아무도 안 쓰네" → 다시 끔: 화면에서 감추고 쓰기·좋아요·신고도 막는다(운영자 키가 있으면 보이고 쓸 수 있다).
 * 다시 켜려면 true.
 */
export const WALL_ENABLED = false;

export type WallAction =
  | { type: "post"; text: string; voter: string; key?: string; parent?: number }
  | { type: "thumb"; id: number; voter: string; v: Thumb }
  | { type: "report"; id: number; voter: string }
  | { type: "admin"; id: number; key: string; action: "delete" | "ban" };

/** 아침 8시(KST)에 바뀌는 담벼락 날짜 'YYYY-MM-DD' */
export function wallDay(now: number) {
  return new Date(now + (9 - RESET_HOUR) * 3600_000).toISOString().slice(0, 10);
}

/** 브라우저 투표자 번호(투표함과 같은 모양: UUID) */
export function isVoterId(v: unknown): v is string {
  return typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);
}

export function isThumb(v: unknown): v is Thumb {
  return v === 1 || v === -1 || v === 0;
}

/**
 * 링크 없이 하는 리딩방·종목 추천 홍보. 띄어쓰기를 지운 글에서 찾는다.
 * ('추천' 하나만으로는 막지 않는다: "추천 받은 종목 다 물림" 같은 글은 받는다)
 */
const PROMO = [
  "리딩방",
  "리딩해",
  "무료리딩",
  "무료추천",
  "종목추천해",
  "추천종목",
  "종목상담",
  "수익보장",
  "원금보장",
  "수익률보장",
  "적중률",
  "급등주추천",
  "세력주",
  "작전주",
  "단톡방",
  "오픈채팅",
  "오픈톡",
  "카톡방",
  "텔레방",
  "밴드가입",
  "입장하세요",
  "들어오세요",
  "문의주세요",
  "연락주세요",
  "쪽지주세요",
  "프로필참고",
  "프로필확인",
  "vip",
  "회원모집",
];

export function isPromo(text: string) {
  const flat = text.replace(/[\s.,·~!?*_\-]/g, "").toLowerCase();
  return PROMO.some((w) => flat.includes(w));
}

/** 담벼락 글 검사. 통과하면 가린 글, 아니면 이유 */
export function checkWallText(s: unknown): { ok: true; text: string } | { ok: false; why: string } {
  if (typeof s === "string" && Array.from(s.trim()).length > WALL_MAX) return { ok: false, why: `${WALL_MAX}자까지 쓸 수 있어요.` };
  const c = checkText(s);
  if (!c.ok) return c;
  if (isPromo(c.text)) return { ok: false, why: "종목 추천·단톡방 홍보는 올릴 수 없어요." };
  return c;
}

/** 오늘 쓴 시각들로 지금 써도 되는지. 되면 null, 아니면 이유 */
export function wallLimit(times: number[], now: number, reply = false) {
  const gap = reply ? WALL_REPLY_GAP_MS : WALL_GAP_MS;
  const max = reply ? WALL_REPLY_PER_DAY : WALL_PER_DAY;
  const last = times.length ? Math.max(...times) : null;
  if (last != null && now - last < gap) return `조금 있다가 다시 써 주세요(${gap / 1000}초에 한 줄).`;
  if (times.length >= max) return `하루에 ${reply ? "댓글 " : ""}${max}개까지 쓸 수 있어요. 내일 아침 8시에 다시 열려요.`;
  return null;
}

/** 익명 번호를 해시한 바이트 넷으로 닉네임을 고른다(같은 번호면 늘 같은 닉네임) */
export function nickFromBytes(b: ArrayLike<number>) {
  const a = ((b[0] << 8) | b[1]) / 65536;
  const c = ((b[2] << 8) | b[3]) / 65536;
  return randomNick(a, c);
}
