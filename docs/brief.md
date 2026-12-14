# 시장 요약 카드 쓰는 법 (예약 작업용)

첫 화면 '지난밤·오늘 볼 것' 카드와 https://kosnas.com/brief 에 쌓이는 글. 하루 두 번(평일 07:30 am, 16:30 pm KST).
**사용량을 아낀다**: 이 문서 말고 다른 문서(CLAUDE.md 등)는 읽지 않는다. 설치·빌드·테스트 금지. 웹 검색은 최대 3번(standard만, extended 금지), WebFetch는 쓰지 않는다(뉴스 사이트는 막혀 있다). 답은 한 줄.

## 무엇을 쓰나 (SK 기준)
- 지수 기록 정리가 아니다. **지난밤·주말에 있었던 일 중 앞으로의 투자에 도움될 것**을 고른다: 무슨 일이 있었나 + 왜 중요한가 + 이번 주 언제 확인하나.
- am(07:30): 간밤 미 증시에서 생긴 일 + 오늘 국장에서 볼 것. 월요일은 주말 소식 포함.
- pm(16:30): 오늘 국장에서 생긴 일 + 오늘 밤 미장에서 볼 것(발표·실적은 한국 시각으로).
- 숫자는 근거로 짧게만. 지수 마감값 나열 금지.

## 지킬 것
- 기사 문장을 옮기거나 한 기사를 바꿔 쓰지 않는다. 사실만 우리 말로. 참고 기사는 제목·언론사·주소만(최대 3개).
- 종목 매수·매도 권유, '오른다'·'사라' 같은 단정 금지. 통계·예측은 '추정'·'과거 통계'로만.
- 확인 못 한 숫자는 쓰지 않는다. 회사 이름은 한글(엔비디아, 마이크론).
- 존댓말 '~요' 체, 짧게.

## 재료
- 이번 주 지표·실적(우리 자료): `python3 -c` 로 `src/data/econ.json` 의 `rows`(d는 미국 날짜+1일, t는 UTC−5 시각이라 KST = d−1일 t+14시간)와 `earnings`(date 그대로, when=pre/after)만 본다.
- **국장 뉴스는 구글 뉴스 한국판 RSS로 먼저 찾는다**(웹 검색은 한국 당일 기사를 거의 못 찾는다). 제목·언론사·시각만 나온다. 검색어마다 한 번, 최대 4번:
  `curl -s "https://news.google.com/rss/search?q=$(python3 -c 'import urllib.parse,sys;print(urllib.parse.quote(sys.argv[1]))' '코스피 마감 when:1d')&hl=ko&gl=KR&ceid=KR:ko" | python3 -c "import re,sys;[print(d[:22],t) for t,d in re.findall(r'<item><title>(.*?)</title>.*?<pubDate>(.*?)</pubDate>',sys.stdin.read())[:15]]"`
  검색어 예: "코스피 마감 when:1d", "외국인 순매수 when:1d", "특징주 when:1d", "뉴욕증시 when:1d". 같은 사실이 여러 언론에 나온 것만 쓴다. 링크는 이 RSS 주소가 아니라 기사 제목·언론사로 웹 검색에서 찾은 원문 주소만 쓰고, 못 찾으면 links에서 뺀다.
- 미국 쪽 뉴스·일정은 웹 검색 3번 안에서. 검색어에 "2026년 12월 14일"처럼 연도까지 붙인 날짜를 넣는다.

## 형식 — `brief-feed/next.json` 하나만 쓴다
```json
{ "date": "2026-12-14", "slot": "am", "at": "2026-12-14T07:30:00+09:00",
  "cards": [ { "head": "유가 6% 급락, 물가 부담 덜까", "body": "금요일 브렌트유가 배럴당 84.77달러로 6% 내렸어요. 이번 주 물가 지표와 금리 경로를 보는 데 가장 큰 변수예요." } ],
  "links": [ { "title": "기사 제목", "source": "언론사", "url": "https://..." } ] }
```
- 카드 수 제한 없음(SK): 중요하다고 판단되는 일은 모두 한 장씩. 억지로 채우지는 않는다. head 20자 안팎(최대 28), body 2문장 80자 안팎(최대 110).
- `node scripts/brief-add.mjs brief-feed/next.json --check` 로 검사한다.

## 올리기
`git add brief-feed/next.json && git commit -m "brief: 날짜 slot" && git push -u origin HEAD` — 이 파일 하나만 커밋한다. 
GitHub Actions(publish-brief.yml)가 main에 넣고 배포한 뒤 브랜치를 지운다. PR은 만들지 않는다.
