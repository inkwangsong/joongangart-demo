# 중앙아트 디지털 악보몰 — 기획 시안과 문서

> 새 세션에서 이어서 작업한다면 먼저 [HANDOFF.md](HANDOFF.md)를 읽으세요 — 작업 순서 · 규칙 · 점검 스크립트(tools/qa) · 최근 결정.

중앙아트 J&A MUSIC의 디지털 악보(낱곡 PDF) 판매 사이트 기획 시안입니다.
**서버 없이 브라우저에서만 도는 프로토타입**이며, 데이터는 모두 예시입니다.

- 배포: https://inkwangsong.github.io/joongangart-demo/
- 개발자 · QA는 [개발 · QA 착수](https://inkwangsong.github.io/joongangart-demo/docs.html#kickoff)부터 보세요.

## 페이지

| 파일 | 내용 |
|---|---|
| `index.html` | 안내(허브) |
| `sheet.html` | 고객 사이트 시안 |
| `admin.html` | 관리자 시안 — 로그인 화면의 ‘테스트 계정’ 버튼 |
| `pitch.html` | 소개 페이지(화면 · 영상) |
| `docs.html` | 기획 문서 8종 — 회의 자료 · 개인정보 · 법률 자문 · 개발 · QA 착수 · 요구사항 · 기능 · 흐름 · 기본 정책서 · 상세 기획서 · 기술 · 서버 명세 · 디자인 가이드 |
| `openapi.yaml` | API 정의(OpenAPI 3.1) |

## 코드

```
src/shop.jsx        고객 시안 (React 18, 한 파일)
src/admin.jsx       관리자 시안 (한 파일)
scripts/build.mjs   src → sheet.html · admin.html (esbuild)
lib/                시안에서 떼어 낸 순수 함수 — 가사 TXT · 저작권료 계산 · 권리자 · CSV · ZIP
test/               lib 테스트 · 기획 문서 검사
server/             서버 — API 82개 동작 구현 + 테스트 26개. 고객 화면의 구매 흐름이 실제로 붙어 있음 (server/README.md)
```

```
npm install
npm run build     # src/*.jsx → sheet.html · admin.html
npm test          # lib 테스트 + 기획 문서 번호 · 링크 검사
npm run serve     # http://localhost:4173

cd server && npm install
npm test          # API 테스트 26개 (qpdf · poppler-utils 필요)
npm run dev       # http://localhost:3000/sheet.html — 내장 DB, 설치 없음. 주문 · 결제 · 발급이 실제로 처리됩니다
```

## 이 코드의 성격

- 화면 구조 · CSS · 문구 · 입력 규칙의 **기준**입니다. 실서비스는 이것을 보고 옮겨 짭니다.
- 시안 화면의 로그인 · 결제 · PDF 발급 · 메일 · 저장은 **흉내만** 냅니다. 서버(`server/`)는 정의한 API를 모두 구현했고, `npm run dev`로 띄우면 고객 화면의 구매 흐름(로그인 → 주문 → 결제 → 악보함 → 다운로드)이 실제 API로 돕니다. 관리자 화면은 아직 붙지 않았습니다. 남은 것은 `server/README.md`에 있습니다.
- `lib/`의 함수는 서버에서 그대로 써도 됩니다(테스트 포함).
- 관리자 시안의 계정은 시연용 공개 값입니다. 실서비스에 쓰지 않습니다.
