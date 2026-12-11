# 「통장안부」

꼬박꼬박 내던 돈이 안 나간 순간을 어르신이 먼저 알아채도록, 돈이 나간 다음 날 "잘 나갔나요?"를 여쭙는 곁의 비서.

* **문제:** 자동이체가 실패해도 한 달 가까이 아무도 알려 주지 않고, 미납은 고지서나 독촉으로 처음 알게 된다. 그 사이 연체료와 신용 불이익이 붙고, 가족도 모른다.
* **해결:** 홈 화면에 둔 웹앱 알림 한 통과 큰 답 버튼 (12/11부터, 무료 배포를 위해 문자에서 바꿈). 확인이 안 되면 다시 여쭙고, 그래도 안 되면 어르신이 정해 둔 분께 "안부 전화 한번 부탁드려요" (금액은 보내지 않음).
* **다음:** 2027년 1~3월 어르신 3~5분과 손 실험 → 무료 배포. 앱이 어려운 분께는 나중에 AI 전화.

## 6회차 사이클 1주차 과제

| 구분 | 문서 |
|---|---|
| 필수 | [03 도메인 스토리](docs/03_domain-story.md): 지금 방식 vs 바뀐 방식 |
| 필수 | [04 PRD 1페이지](docs/04_prd.md): 문제·타겟·흐름·안 만들 것·지표·채널·지킬 것 |
| 선택 | [01 시장조사](docs/01_market.md) |
| 선택 | [02 인터뷰](docs/02_interview.md): 실제 인터뷰 대신 설문 응답 8명으로 채운 기록 |

## 그 밖의 자료

| 폴더 | 내용 |
|---|---|
| [docs/research](docs/research) | 설문 원문·결과(자녀 8명, 어르신 10명), 외부 리뷰, 미납 뒤 시간표 조사 |
| [docs/interviews](docs/interviews) | 인터뷰 질문지와 요청 메일 |
| [docs/pilot](docs/pilot) | 손 실험 설계 (2027년 1~3월) |
| [docs/00_handoff.md](docs/00_handoff.md) | 작업 이어가기 노트 |

## 앱 실행 방법

화면은 Next.js로 만들고(아직 기본 화면만 있음) Vercel에 올립니다. 규칙은 [CLAUDE.md](CLAUDE.md).

* **사이트:** https://huddling-mvp-delta.vercel.app (main에 올리면 자동으로 다시 배포)
* **데이터베이스·로그인:** Supabase (Vercel Storage에서 연결, 프로젝트 이름 huddling-mvp)
* **내 컴퓨터에서 실행할 때:** Vercel 프로젝트 → Storage → huddling-mvp의 `.env.local` 내용을 이 폴더의 `.env.local` 파일로 저장한다. 이 파일은 GitHub에 올라가지 않는다.

```bash
npm install
npm run dev
```

브라우저에서 http://localhost:3000 을 엽니다.
