"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

interface InstallPrompt extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DONE_KEY = "kosnas:installed";

function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
}

function isIos() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

/** 홈 화면 추가가 안 되는 앱 안 브라우저(네이버·카카오톡·다음·인스타·페이스북·라인 등) */
function inAppName(): string | null {
  const ua = navigator.userAgent;
  if (/KAKAOTALK/i.test(ua)) return "kakao";
  if (/NAVER\(inapp|NaverMatome|Whale\/.*inapp/i.test(ua)) return "naver";
  if (/DaumApps|Instagram|FBAN|FBAV|Line\/|everytimeApp|BAND\//i.test(ua)) return "other";
  if (/Android/.test(ua) && /; wv\)/.test(ua)) return "other";
  return null;
}

function isAndroid() {
  return /Android/.test(navigator.userAgent);
}

/** 같은 주소를 바깥 브라우저로 연다. 열고 나면 설치 창을 띄우도록 ?install=1을 붙인다 */
function openOutside(app: string) {
  const u = new URL(location.href);
  u.searchParams.set("install", "1");
  const url = u.toString();
  if (app === "kakao") {
    location.href = `kakaotalk://web/openExternal?url=${encodeURIComponent(url)}`;
    return true;
  }
  if (isAndroid()) {
    location.href = `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(url)};end`;
    return true;
  }
  return false;
}

function remembered() {
  try {
    return localStorage.getItem(DONE_KEY) === "1";
  } catch {
    return false;
  }
}

function remember() {
  try {
    localStorage.setItem(DONE_KEY, "1");
  } catch {}
}

/**
 * 앱 설치(홈 화면에 추가) 버튼.
 * 안드로이드·PC 크롬은 브라우저 설치 창을 띄우고, 이미 설치했으면 브라우저가 알려주지 않아 버튼이 숨는다.
 * 아이폰은 설치 창을 띄울 수 없어 공유 메뉴 안내를 보여주고, "이미 추가했어요"를 누르면 다시 보이지 않는다.
 * 네이버·카카오톡 같은 앱 안 브라우저는 홈 화면 추가가 안 된다. 카카오톡은 바깥 브라우저로,
 * 안드로이드는 크롬으로 같은 주소를 열고(?install=1 → 설치 버튼 창), 아이폰의 다른 앱은 Safari로 여는 법을 안내한다.
 * 홈 화면에서 연 경우에는 항상 숨긴다.
 */
export function InstallButton() {
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [ios, setIos] = useState(false);
  const [inApp, setInApp] = useState<string | null>(null);
  const [guide, setGuide] = useState<"ios" | "inapp" | "ready" | null>(null);

  useEffect(() => {
    if (isStandalone()) return;
    // 앱 안 브라우저에서 넘어온 경우: 설치 창은 누를 때만 뜨므로 큰 버튼 하나를 먼저 보인다
    const fromApp = new URLSearchParams(location.search).get("install") === "1";
    if (fromApp) {
      const u = new URL(location.href);
      u.searchParams.delete("install");
      history.replaceState(history.state, "", u.toString());
    }
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPrompt(e as InstallPrompt);
      if (fromApp) setGuide("ready");
    };
    const onInstalled = () => {
      remember();
      setPrompt(null);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    const app = inAppName();
    /* eslint-disable react-hooks/set-state-in-effect -- 브라우저 정보는 그린 뒤에만 알 수 있다 */
    if (app && !remembered()) setInApp(app);
    else if (isIos() && !remembered()) {
      setIos(true);
      if (fromApp) setGuide("ios");
    }
    /* eslint-enable react-hooks/set-state-in-effect */
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (!prompt && !ios && !inApp) return null;

  const install = async () => {
    if (!prompt) return;
    setGuide(null);
    await prompt.prompt();
    const { outcome } = await prompt.userChoice;
    if (outcome === "accepted") remember();
    setPrompt(null);
  };

  const click = async () => {
    if (prompt) return install();
    if (inApp) {
      if (openOutside(inApp)) return;
      return setGuide("inapp");
    }
    setGuide("ios");
  };

  const done = () => {
    remember();
    setGuide(null);
    setIos(false);
    setInApp(null);
  };

  const close = () => setGuide(null);
  const shareIcon = (
    <svg className="ig-svg" viewBox="0 0 24 24" aria-label="공유" role="img">
      <path
        d="M12 3v12M7.5 7.5 12 3l4.5 4.5M6 11H5v10h14V11h-1"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
  const addIcon = (
    <svg className="ig-svg" viewBox="0 0 24 24" aria-hidden>
      <rect x="4" y="4" width="16" height="16" rx="4" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M12 8.5v7M8.5 12h7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
  const moreIcon = (
    <svg className="ig-svg" viewBox="0 0 24 24" aria-label="더보기" role="img">
      <circle cx="5.5" cy="12" r="1.8" fill="currentColor" />
      <circle cx="12" cy="12" r="1.8" fill="currentColor" />
      <circle cx="18.5" cy="12" r="1.8" fill="currentColor" />
    </svg>
  );
  const compassIcon = (
    <svg className="ig-svg" viewBox="0 0 24 24" aria-hidden>
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="m15.5 8.5-2 5-5 2 2-5z" fill="currentColor" />
    </svg>
  );
  const checkIcon = (
    <svg className="ig-svg" viewBox="0 0 24 24" aria-hidden>
      <path d="m5 12.5 4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );

  const head = (title: string) => (
    <div className="ig-head">
      <span className="ig-badge">
        <DownloadIcon />
      </span>
      <div>
        <b>{title}</b>
        <small>무료 · 앱스토어 없이 10초면 끝</small>
      </div>
    </div>
  );

  const steps = (items: [ReactNode, ReactNode, ReactNode][]) => (
    <ol className="ig-steps">
      {items.map(([icon, title, sub], i) => (
        <li key={i}>
          <span className="ig-num">{i + 1}</span>
          <div className="ig-text">
            <b>{title}</b>
            {sub && <small>{sub}</small>}
          </div>
          <span className="ig-icon">{icon}</span>
        </li>
      ))}
    </ol>
  );

  return (
    <>
      <button className="fab fab-sub" onClick={click}>
        <DownloadIcon /> 앱 설치
      </button>
      {/* 버튼 줄이 transform을 써서, 안내 창은 body에 그려야 화면 전체를 덮는다 */}
      {guide &&
        createPortal(
          <div className={`sheet-bg${guide === "ios" ? " install-ios" : ""}`} onClick={close} role="dialog" aria-modal="true" aria-label="KosNas 앱 설치 방법">
            <div className="sheet install-guide" onClick={(e) => e.stopPropagation()}>
              {guide === "ready" && (
                <>
                  {head("KosNas 앱 설치")}
                  <p className="ig-lead">
                    아래 <b>설치하기</b>를 누르고, 뜨는 창에서 <b>설치</b>만 누르면 끝이에요.
                  </p>
                  <div className="install-actions">
                    <button className="share-btn" onClick={close}>
                      나중에
                    </button>
                    <button className="share-btn primary" onClick={install}>
                      설치하기
                    </button>
                  </div>
                </>
              )}
              {guide === "inapp" && (
                <>
                  {head("Safari에서 설치할 수 있어요")}
                  {steps([
                    [moreIcon, <>더보기 또는 공유 누르기</>, "화면 아래나 위 모서리의 ⋯ 버튼"],
                    [compassIcon, <>Safari로 열기</>, "‘다른 브라우저로 열기’도 괜찮아요"],
                    [addIcon, <>공유 → 홈 화면에 추가</>, "Safari 아래 가운데 공유 버튼에서"],
                  ])}
                  <div className="install-actions">
                    <button className="share-btn" onClick={done}>
                      이미 설치했어요
                    </button>
                    <button className="share-btn primary" onClick={close}>
                      확인
                    </button>
                  </div>
                </>
              )}
              {guide === "ios" && (
                <>
                  {head("KosNas 앱 설치")}
                  {steps([
                    [shareIcon, <>공유 버튼 누르기</>, <>화면 아래 가운데 · 안 보이면 ⋯ 먼저</>],
                    [addIcon, <>홈 화면에 추가</>, "메뉴를 조금 내리면 있어요"],
                    [checkIcon, <>오른쪽 위 추가</>, "홈 화면에 KosNas 아이콘이 생겨요"],
                  ])}
                  <div className="install-actions">
                    <button className="share-btn" onClick={done}>
                      이미 설치했어요
                    </button>
                    <button className="share-btn primary" onClick={close}>
                      확인
                    </button>
                  </div>
                </>
              )}
            </div>
            {guide === "ios" && (
              <span className="install-arrow" aria-hidden>
                ↓
              </span>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}

/** 설치(내려받기) 아이콘: 아래 화살표 + 받침 */
function DownloadIcon() {
  return (
    <svg className="dl-icon" viewBox="0 0 24 24" aria-hidden>
      <path d="M12 3.5v11M7 10l5 5 5-5M4.5 16v3.5h15V16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
