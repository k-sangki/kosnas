"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { StockLogo } from "./StockLogo";

export type PromoItem = {
  slug: string;
  ko: string;
  ticker: string;
  logo: string | null;
  n: number;
};

/**
 * 첫 화면 투표 아래: 미장 종목 기관 보유 페이지로 이끄는 카드(2026-12-15 SK).
 * 미국 종목 중 하나를(유명 투자자가 없으면 '보유 중인 기관의 비중 순위') 5초마다 무작위로 바꿔 보여 준다. 처음 그림은 서버와 같게 첫 종목.
 */
export function UsHoldersPromo({ items }: { items: PromoItem[] }) {
  const [k, setK] = useState(0);
  useEffect(() => {
    if (items.length < 2) return;
    const t = setInterval(
      () =>
        setK((v) => {
          const r = Math.floor(Math.random() * (items.length - 1));
          return r >= v ? r + 1 : r; // 같은 종목이 연달아 나오지 않게
        }),
      5000,
    );
    return () => clearInterval(t);
  }, [items]);
  if (!items.length) return null;
  const it = items[k % items.length];
  return (
    // 캡처 공유에는 넣지 않는다(2026-12-16 SK)
    <section className="card us-promo no-capture">
      <p className="us-promo-head muted">
        미국 종목, 유명 투자자 누가 가지고 있을까
      </p>
      <Link href={`/live/${it.slug}`} className="us-promo-row" key={it.slug}>
        <StockLogo src={it.logo} name={it.ko} />
        <span className="us-promo-name">
          <b>{it.ko}</b>
          <small className="muted">{it.ticker}</small>
        </span>
        <span className="us-promo-text">
          {it.n > 0 ? (
            <>
              보유 중인 투자자 <b className="us-promo-n">{it.n}명</b> 확인
            </>
          ) : (
            <>
              보유 <b className="us-promo-n">기관 비중 순위</b> 확인
            </>
          )}
        </span>
        <i className="tri tri-right" aria-hidden />
      </Link>
      <Link href="/us" className="us-promo-all muted">
        {items.length}개 종목 모두 보기
      </Link>
    </section>
  );
}
