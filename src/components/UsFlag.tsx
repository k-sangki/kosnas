/**
 * 작은 성조기 아이콘(윈도에서는 🇺🇸 이모지가 글자로 나와 SVG로 그린다, KrFlag와 같은 3:2 크기).
 * 줄 13개(빨강 7·흰 6), 왼쪽 위 파란 칸. 18px 크기에서는 별 50개가 보이지 않아 흰 점 9개로 줄였다.
 */
const STRIPES = Array.from({ length: 7 }, (_, i) => i * 2);
const STARS = [0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => [3 + c * 4.6 + (r % 2) * 1.2, 2.5 + r * 3.8]));

export function UsFlag({ className = "kr-flag" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 36 24" aria-hidden>
      <defs>
        <clipPath id="us-flag-clip">
          <rect width="36" height="24" rx="2" />
        </clipPath>
      </defs>
      <g clipPath="url(#us-flag-clip)">
        <rect width="36" height="24" fill="#fff" />
        {STRIPES.map((k) => (
          <rect key={k} y={(k * 24) / 13} width="36" height={24 / 13} fill="#b22234" />
        ))}
        <rect width="16" height={(24 * 7) / 13} fill="#3c3b6e" />
        {STARS.map(([x, y]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r="0.85" fill="#fff" />
        ))}
      </g>
    </svg>
  );
}
