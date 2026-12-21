// 시장 요약 한 묶음(brief-feed/next.json)을 검사해 src/data/brief-latest.json·brief-archive.json에 넣는다.
// 쓰는 곳: .github/workflows/publish-brief.yml(예약 작업이 올린 글을 main에 반영). 의존성 없음.
import { readFileSync, writeFileSync } from "node:fs";

const args = process.argv.slice(2);
const check = args.includes("--check");
const file = args.find((a) => !a.startsWith("--")) ?? "brief-feed/next.json";
const b = JSON.parse(readFileSync(file, "utf8"));
const SLOTS = ["am", "pm", "us-close", "kr-pre", "kr-close", "us-pre"];
const bad = (m) => {
  console.error(`brief-add: ${m}`);
  process.exit(1);
};
if (!/^\d{4}-\d{2}-\d{2}$/.test(b.date ?? "")) bad("date 형식");
if (!SLOTS.includes(b.slot)) bad("slot 값");
if (b.at !== undefined && Number.isNaN(Date.parse(b.at))) bad("at 형식");
if (!Array.isArray(b.cards) || b.cards.length < 1) bad("카드는 1장 이상");
for (const c of b.cards) {
  if (!c.head || !c.body) bad("카드 head·body 필요");
  if (c.head.length > 28) bad(`제목이 김(28자): ${c.head}`);
  if (c.body.length > 110) bad(`설명이 김(110자): ${c.body}`);
}
for (const l of b.links ?? []) if (!/^https:\/\//.test(l.url ?? "") || !l.title || !l.source) bad("링크 형식");
// at = 실제로 올린 시각(2026-12-22 SK: 07:00에 이미 '07:30'으로 보였다 — 작업이 정해진 시각을 적어 넣고 있었다).
// 글에 적힌 at은 쓰지 않는다. 시험용으로만 --keep-at.
const kstNow = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 19) + "+09:00";
const at = args.includes("--keep-at") && b.at ? b.at : kstNow();
const brief = { id: `${b.date}-${b.slot}`, date: b.date, slot: b.slot, at, cards: b.cards, ...(b.links?.length ? { links: b.links.slice(0, 3) } : {}) };

if (check) {
  console.log(`brief-add: ${brief.id} 검사 통과`);
  process.exit(0);
}
const AP = "src/data/brief-archive.json";
const archive = JSON.parse(readFileSync(AP, "utf8"));
archive.items = [brief, ...archive.items.filter((x) => x.id !== brief.id)].sort((x, y) => (x.at < y.at ? 1 : -1));
writeFileSync(AP, JSON.stringify(archive, null, 1) + "\n");
writeFileSync("src/data/brief-latest.json", JSON.stringify({ brief: archive.items[0] }, null, 1) + "\n");
console.log(`brief-add: ${brief.id} (${archive.items.length}개)`);
