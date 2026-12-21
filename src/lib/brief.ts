import latestJson from "@/data/brief-latest.json";

/**
 * 시장 요약 카드 뉴스(2026-12-09 SK): 하루 네 번 바뀌는 글자만의 카드 3~4장.
 * Claude 예약 작업이 우리 자료(무기한선물·경제지표·일정·공시)와 웹에서 확인한 사실로 쓰고,
 * src/data/brief-latest.json(첫 화면)과 brief-archive.json(지난 요약 모음)에 커밋한다.
 * 기사 본문을 옮기거나 한 기사를 바꿔 쓰지 않는다 — 참고 기사는 제목·언론사·링크만.
 */
export type BriefSlot = "am" | "pm" | "us-close" | "kr-pre" | "kr-close" | "us-pre";

export interface BriefCard {
  head: string;
  body: string;
}

export interface BriefLink {
  title: string;
  source: string;
  url: string;
}

export interface Brief {
  /** 2026-12-09-us-close */
  id: string;
  /** 한국 날짜 */
  date: string;
  slot: BriefSlot;
  /** 쓴 시각(ISO, +09:00) */
  at: string;
  cards: BriefCard[];
  links?: BriefLink[];
}

export const SLOTS: Record<BriefSlot, { name: string; short: string; title: string; order: number }> = {
  am: { name: "아침 브리핑", short: "아침", title: "지난밤·오늘 볼 것", order: 0 },
  pm: { name: "저녁 브리핑", short: "저녁", title: "국장 정리·오늘 밤 볼 것", order: 2 },
  "us-close": { name: "간밤 미 증시 요약", short: "간밤 미장", title: "지난밤 요약", order: 0 },
  "kr-pre": { name: "오늘 국장 주목할 것", short: "국장 장전", title: "오늘 국장 볼 것", order: 1 },
  "kr-close": { name: "국장 마감 요약", short: "국장 마감", title: "오늘 국장 정리", order: 2 },
  "us-pre": { name: "오늘 미장 주목할 것", short: "미장 장전", title: "오늘 밤 미장 볼 것", order: 3 },
};

/** 첫 화면에 보일 가장 최근 묶음(없으면 null) */
export const latestBrief = (latestJson as { brief: Brief | null }).brief;

/** a가 b보다 뒤에 쓴 묶음인가(다른 묶음이고 시각이 같거나 늦음) */
export const newerBrief = (a: Brief, b: Brief) => a.id !== b.id ? Date.parse(a.at) >= Date.parse(b.at) : a.at !== b.at || a.cards.length !== b.cards.length || a.cards.some((c, i) => c.head !== b.cards[i]?.head || c.body !== b.cards[i]?.body);

export const kstHm = (iso: string) => {
  const d = new Date(new Date(iso).getTime() + 9 * 3600_000);
  return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
};

/** 카드 머리줄 시각: 12/14(월) 16:30 (2026-12-14 SK: 시각 앞에 날짜) */
export const kstStamp = (iso: string) => {
  const d = new Date(new Date(iso).getTime() + 9 * 3600_000);
  const w = "일월화수목금토"[d.getUTCDay()];
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${w}) ${kstHm(iso)}`;
};

export const dayName = (date: string) => {
  const [y, m, d] = date.split("-").map(Number);
  const w = "일월화수목금토"[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${m}월 ${d}일(${w})`;
};

/** 날짜별로 묶고(최근 날짜 먼저) 하루 안은 시간 순서 */
export function byDay(items: Brief[]) {
  const map = new Map<string, Brief[]>();
  for (const b of items) map.set(b.date, [...(map.get(b.date) ?? []), b]);
  return [...map.entries()]
    .sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .map(([date, list]) => ({ date, list: list.sort((a, b) => SLOTS[a.slot].order - SLOTS[b.slot].order) }));
}
