import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import { CONTACT_EMAIL, TextPage } from "@/components/TextPage";

export const metadata: Metadata = pageMeta({
  title: "개인정보처리방침",
  description: "KosNas 개인정보처리방침",
  path: "/privacy",
});

export default function Privacy() {
  return (
    <TextPage title="개인정보처리방침">
      <p>시행일: 2026년 10월 20일 (2026년 10월 23일 익명 채팅 항목 추가)</p>
      <p>
        KosNas(이하 &quot;서비스&quot;)는 회원가입 없이 이용할 수 있으며, 이름·전화번호·이메일 같은 개인정보를 수집하지 않습니다. 서비스 이용 과정에서 처리되는
        정보와 처리 방법은 다음과 같습니다.
      </p>

      <h2>1. 외부 서비스</h2>
      <ul>
        <li>종목 차트: KosNas가 공공데이터로 직접 그리며, 이 과정에서 이용자 정보를 다른 곳에 보내지 않습니다.</li>
        <li>
          이용 통계: Google 애널리틱스로 방문 페이지, 체류 시간, 기기·브라우저 종류 같은 이용 통계를 쿠키로 수집해 서비스 개선에 씁니다. 이름이나 연락처처럼 개인을
          알아볼 수 있는 정보는 수집하지 않으며,{" "}
          <a href="https://tools.google.com/dlpage/gaoptout" target="_blank" rel="noopener noreferrer">
            Google 애널리틱스 차단 브라우저 부가기능
          </a>
          으로 수집을 거부할 수 있습니다.
        </li>
        <li>호스팅: Cloudflare가 서비스 보안과 운영을 위해 접속 기록(IP 주소, 브라우저 정보 등)을 처리할 수 있습니다.</li>
      </ul>

      <h2>2. 익명 채팅</h2>
      <p>
        첫 화면의 실시간 채팅은 로그인 없이 쓰는 익명 채팅입니다. 이용자가 정한 닉네임과 메시지, 보낸 시각만 저장하며 24시간 뒤(또는 최근 300개를 넘으면) 지웁니다.
        닉네임은 이용자의 브라우저에만 저장됩니다. 도배·사칭을 막기 위해 접속 IP 주소를 그날만 쓰는 일방향 해시로 바꾼 짧은 꼬리표(예: #1a2b)를 메시지에 붙이며, IP
        주소 자체는 저장하지 않습니다. 메시지에 개인정보를 쓰지 마세요.
      </p>
      <p>
        첫 화면의 &lsquo;오늘의 한마디&rsquo;도 같은 방식입니다. 글과 쓴 시각, 브라우저마다 만든 익명 번호에서 나온 닉네임, 도배를 막는 그날의 꼬리표만 저장합니다. 글은 날마다 비우지 않고 쌓이며, 운영자가 지우거나
        신고로 숨겨질 때까지 남습니다. 좋아요를 누른 기록은 브라우저마다 만든 익명 번호로만 남깁니다.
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
        개인정보 관련 문의는 <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>로 보내주세요.
      </p>

      <h2>5. 변경</h2>
      <p>이 방침이 바뀌면 이 페이지에 시행일과 함께 알립니다.</p>
    </TextPage>
  );
}
