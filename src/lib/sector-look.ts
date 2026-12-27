/** 섹터 페이지의 색과 그림(2026-12-27 SK: 흑백 같아 보여서). 빨강·파랑은 증가·감소에만 쓰므로 섹터 색에서 뺐다 */
const V = "#7c5cf0";
const T = "#00a88a";
const O = "#ee6f2d";
const M = "#e2559a";
const Y = "#e09a00";
const G = "#2a9d3f";

const LOOKS: Record<string, [string, string]> = {
  semis: [V, "💾"],
  display: [M, "🖥️"],
  electronics: [T, "🔌"],
  battery: [G, "🔋"],
  power: [Y, "⚡"],
  ship: [T, "🚢"],
  defense: [G, "🛩️"],
  auto: [O, "🚗"],
  machinery: [Y, "⚙️"],
  chem: [V, "🧪"],
  cosmetics: [M, "💄"],
  pharma: [T, "💊"],
  meddevice: [M, "🩺"],
  steel: [O, "🔩"],
  energy: [O, "🛢️"],
  utilities: [Y, "💡"],
  construction: [O, "🏗️"],
  food: [Y, "🍜"],
  apparel: [M, "👕"],
  retail: [O, "🛒"],
  transport: [T, "🚚"],
  telecom: [V, "📡"],
  internet: [G, "🌐"],
  game: [V, "🎮"],
  media: [M, "🎬"],
  finance: [G, "🏦"],
};

export function sectorLook(id: string) {
  const [color, emoji] = LOOKS[id] ?? [T, "📊"];
  return { color, emoji };
}

/** 산업 색. 다섯 개까지만 색을 주고 나머지는 회색(색각 이상에서도 이웃 색이 구별되는 순서로 확인함). 값은 globals.css */
export function indColors(ids: string[]): Record<string, string> {
  return Object.fromEntries(ids.map((id, i) => [id, i < 5 ? `var(--cat-${i + 1})` : "var(--line-2)"]));
}

const THEME_LOOKS: Record<string, [string, string]> = {
  robot: [T, "🤖"],
  ess: [G, "🔋"],
  nuclear: [Y, "⚛️"],
  quantum: [V, "🌀"],
  datacenter: [V, "🗄️"],
  autonomous: [O, "🚗"],
  obesity: [M, "💉"],
  crypto: [Y, "🪙"],
  glass: [T, "🔲"],
  space: [V, "🚀"],
};

export function themeLook(id: string) {
  const [color, emoji] = THEME_LOOKS[id] ?? [T, "📊"];
  return { color, emoji };
}
