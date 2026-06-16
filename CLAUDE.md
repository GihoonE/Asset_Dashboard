# StockPort — CLAUDE.md

## 프로젝트 개요

Bloomberg/Finviz 스타일의 개인 주식 포트폴리오 트래커. 데스크탑(1280px+) 전용, 다크 모드 기본.

**현재 상태**: 프론트엔드 단독 앱 (백엔드/DB 연동 전). 데이터는 `src/data.js`에 하드코딩.

---

## 실행

```bash
npm run dev      # 프론트 개발 서버 (localhost:5173)
npm run server   # 백엔드 API 서버 (localhost:3001)
npm run build    # 프로덕션 빌드
```

백엔드 첫 실행 전 가상환경 세팅:
```bash
python3 -m venv venv
venv/bin/pip install -r requirements.txt
```

---

## 스택

| 항목 | 내용 |
|------|------|
| 프론트 | React 18 + Vite 5 |
| 백엔드 | Python 3 + FastAPI + Uvicorn |
| DB | SQLite3 (`server/stockport.db`) |
| 스타일 | CSS 변수 (`src/index.css`) + 컴포넌트 인라인 스타일 |
| 상태관리 | `useState` / `useMemo` (외부 라이브러리 없음) |
| 폰트 | Inter (숫자/영문, Google Fonts CDN) + Pretendard (한글, CDN) |
| 라우팅 | 없음 — 탭 전환으로 처리 |

---

## 파일 구조

```
server/
  main.py                # FastAPI 앱 + 전체 API 라우트 (포트 3001)
  db.py                  # SQLite 연결 + 스키마 초기화 + Depends 주입
  ticker_sync.py         # KRX/NASDAQ/OTHER 파일 파서
  stockport.db           # SQLite DB 파일 (gitignore)
  ticker_info/           # 종목 파일 보관 폴더 (날짜별 하위 폴더)
src/
  index.css              # CSS 변수(테마 토큰) + 글로벌 리셋
  main.jsx               # React 진입점
  App.jsx                # 루트 — 탭/테마/모달 상태 관리
  data.js                # 하드코딩 샘플 데이터 (API 연동 전 임시)
  components/
    Header.jsx           # 상단 네비 (탭 + 다크/라이트 토글)
    SummaryCards.jsx     # 요약 카드 4개 (원화/달러 포지션, 총 평가)
    Heatmap.jsx          # Squarified Treemap — ResizeObserver로 반응형
    TransactionTable.jsx # 거래내역 테이블 + 필터/검색 바
    AddTransactionModal.jsx # 거래 추가 모달
design.md                # 디자인 명세 (한국어)
design_prompt.md         # AI 디자인 도구용 영문 프롬프트
```

---

## 디자인 토큰 (CSS 변수)

```css
/* 다크 모드 (기본, :root) */
--bg: #0d0d0d          /* 최외곽 배경 */
--panel: #161616       /* 카드/패널 */
--panel2: #1e1e1e      /* 모달 배경 */
--border: #2a2a2a      /* 구분선 */
--text: #e8e8e8        /* 기본 텍스트 */
--muted: #888888       /* 보조 텍스트 */
--up: #00c087          /* 수익/BUY */
--down: #e84040        /* 손실/SELL */
--accent: #4a9eff      /* 강조(탭 활성, 버튼) */

/* 라이트 모드 (.app[data-theme='light']) */
--bg: #f5f5f5
--panel: #ffffff
--panel2: #ffffff
--border: #e0e0e0
--text: #1a1a1a
--muted: #666666
```

테마 전환: `<div class="app" data-theme="dark|light">` — 하드코딩 색상값 쓰지 말고 항상 CSS 변수 사용.

---

## 코딩 컨벤션

- **스타일**: 인라인 스타일 객체로 작성. CSS 모듈이나 Tailwind 도입하지 않음.
- **숫자**: `fontVariantNumeric: 'tabular-nums'` — 금액/비율 컬럼 정렬용으로 이미 App 루트에 적용됨.
- **색상**: 수익/손실 색상은 항상 `var(--up)` / `var(--down)` 사용.
- **컴포넌트**: 파일당 하나의 default export, 작은 헬퍼는 같은 파일 하단에.
- **주석**: 사용자가 작성한 주석은 공부 목적이므로 절대 삭제하지 않음.
- **종목 표시**: 티커가 숫자로만 이루어진 경우(`/^\d+$/.test(ticker)`) 국장으로 판단 → `name` 표시. 영문 티커는 `ticker` 그대로 표시.

---

## 주요 로직

### Heatmap (`src/components/Heatmap.jsx`)
- Squarified Treemap 알고리즘 직접 구현 (외부 라이브러리 없음).
- 박스 크기 = `valKRW` (원화 환산 평가금액 비중).
- 색상 = `ret` (%) 기준 7단계 (`#8b0000` ~ `#006400`).
- `ResizeObserver`로 컨테이너 크기 감지 → 즉시 재계산.
- 호버 툴팁은 `position: fixed`로 뷰포트 기준 위치 조정.

### 거래내역 필터 (`src/components/TransactionTable.jsx`)
- 일/주/월 기준은 전체 데이터 중 **최신 날짜로부터** 역산.
- 첫 진입 / 전량 매도 태그: 종목별로 그룹핑 후 첫 BUY / 마지막 SELL에 자동 부착.

### 테마 전환
- `App.jsx`의 `dark` state → `data-theme` prop → CSS 변수 자동 스위치.
- 컴포넌트는 `dark` prop 받을 필요 없음 (CSS 변수만 쓰면 됨). Header만 예외적으로 토글 아이콘 위치 계산에 사용.

---

## 다음 작업 예정

- 백엔드 연동 (DB) — `feature/DB` 브랜치
- `data.js` → API 호환 구조로 교체
- 실시간 시세 연동 가능성
