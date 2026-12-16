import type { Metadata } from "next";
import Link from "next/link";
import { pageMeta } from "@/lib/seo";
import { CONTACT_EMAIL, TextPage } from "@/components/TextPage";

export const metadata: Metadata = pageMeta({
  title: "개인정보처리방침",
  description: "코스나스(KosNas) 개인정보처리방침 — 이용 통계, 쿠키·광고 설정, 비활성화된 커뮤니티 기능 처리 기준 안내.",
  path: "/privacy",
});

export default function Privacy() {
  return (
    <TextPage title="개인정보처리방침">
      <p>시행일: 2026년 10월 20일 (최종 개정: 2026년 12월 16일 — 익명 채팅·오늘의 한마디 미운영 상태 반영)</p>
      <p>
        KosNas(이하 &quot;서비스&quot;)는 회원가입 없이 이용할 수 있으며, 이름·전화번호·이메일 같은 개인정보를 수집하지 않습니다. 서비스 이용 과정에서 처리되는
        정보와 처리 방법은 다음과 같습니다.
      </p>

      <h2>1. 외부 서비스 및 로그</h2>
      <ul>
        <li>종목 차트 및 금융 지표: 공공데이터포털(금융위원회), DART, SEC EDGAR 등 공개 자료로 KosNas가 직접 계산·그리며, 이 과정에서 이용자 정보를 외부에 전송하지 않습니다.</li>
        <li>
          이용 통계: Google 애널리틱스로 방문 페이지, 체류 시간, 기기·브라우저 종류 같은 이용 통계를 쿠키로 수집해 서비스 개선에 씁니다. 이름이나 연락처처럼 개인을
          알아볼 수 있는 정보는 수집하지 않으며,{" "}
          <a href="https://tools.google.com/dlpage/gaoptout" target="_blank" rel="noopener noreferrer">
            Google 애널리틱스 차단 브라우저 부가기능
          </a>
          으로 수집을 거부할 수 있습니다.
        </li>
        <li>호스팅: Cloudflare가 서비스 보안과 운영을 위해 접속 기록(IP 주소, 브라우저 정보 등)을 처리할 수 있습니다.</li>
        <li>브라우저 저장소(localStorage): 테마 설정(다크/라이트), 대시보드 카드 배치 등 개인 화면 설정은 이용자의 브라우저에만 저장되며 서버로 전송되지 않습니다.</li>
      </ul>

      <h2>2. 익명 채팅 및 오늘의 한마디 (현재 미운영)</h2>
      <p>
        실시간 익명 채팅과 &lsquo;오늘의 한마디&rsquo; 담벼락 기능은 <b>현재 비활성화(미운영) 상태</b>이며, 일반 이용자의 화면 노출과 서버 접속·글쓰기가 모두 차단되어 있습니다.
      </p>
      <p>
        향후 해당 기능을 다시 운영하는 경우에도 로그인 없이 최소 정보만 처리합니다. 실시간 채팅은 이용자가 정한 닉네임·메시지·보낸 시각만 최대 24시간(또는 최근 300개) 보관하며, 도배·사칭 방지를 위해 접속 IP 원문은 저장하지 않고 당일용 일방향 해시 꼬리표(예: #1a2b)만 사용합니다.
      </p>

      <h2>3. 광고와 쿠키</h2>
      <p>
        서비스는 Google 애드센스 광고를 게재할 수 있습니다. Google을 비롯한 제3자 광고 사업자는 쿠키를 사용해 이용자의 이전 방문 기록을 바탕으로 광고를 게재할 수
        있습니다. 맞춤 광고는{" "}
        <a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer">
          Google 광고 설정
        </a>
        에서 끌 수 있고, 제3자 광고 쿠키는{" "}
        <a href="https://www.aboutads.info/choices" target="_blank" rel="noopener noreferrer">
          aboutads.info
        </a>
        에서 거부할 수 있습니다. 자세한 내용은{" "}
        <a href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noopener noreferrer">
          Google의 파트너 사이트 데이터 사용 방식
        </a>
        을 참고하세요.
      </p>

      <h2>4. 문의</h2>
      <p>
        개인정보 관련 문의는 <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>로 보내주세요. 서비스 이용 조건과 금융 정보 면책 조항은{" "}
        <Link href="/terms">이용약관</Link>에서 확인할 수 있습니다.
      </p>

      <h2>5. 변경</h2>
      <p>이 방침이 바뀌면 이 페이지에 시행일과 함께 알립니다.</p>
    </TextPage>
  );
}
