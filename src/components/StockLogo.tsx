/** 미국 종목 로고(없으면 첫 글자 동그라미). 로고는 회사를 알아보게 하려는 표시일 뿐이다 */
export function StockLogo({ src, name, size = 36 }: { src: string | null; name: string; size?: number }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element -- 정적 내보내기라 next/image 최적화를 쓰지 않는다
    <img className="stock-logo" src={src} alt={`${name} 로고`} width={size} height={size} loading="lazy" />
  ) : (
    <span className="stock-logo stock-logo-letter" style={{ width: size, height: size, fontSize: size * 0.42 }} aria-hidden>
      {name.slice(0, 1)}
    </span>
  );
}
