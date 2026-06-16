# StockPort

Bloomberg/Finviz 스타일의 개인 주식 포트폴리오 트래커. 국내주(KRX)와 미국주(NASDAQ) 통합 관리, 다크 모드 기본.

---

## 왜 만들었나

증권사 앱은 단일 계좌만 보여주고, 스프레드시트는 현재가를 수동으로 넣어야 한다. 국내/미국 주식을 한 화면에서 원화 기준으로 통합 집계하고, 히트맵으로 비중을 직관적으로 파악하고 싶어서 직접 만들었다.

- 외부 SaaS 없이 로컬에서 완전히 자기 자신의 데이터를 소유
- Toss Open API로 국내/미국 현재가 + 환율 자동 갱신
- 매수/매도 거래를 기록하면 평균단가와 보유 수량을 자동 계산

---

## 주요 기능

| 기능 | 설명 |
|------|------|
| **히트맵** | Squarified Treemap 알고리즘으로 원화 평가금액 비중 시각화. 수익률에 따라 색상 7단계 |
| **포지션 요약** | 원화/달러 포지션 총액, 총 평가금액, 환율 카드 4개 |
| **보유 종목** | 종목별 평균단가·현재가·수익률·평가금액 (KRW 환산) |
| **거래내역** | 전체/일/주/월 필터 + 종목 검색. 첫 진입/전량 매도 자동 태깅 |
| **거래 추가** | 종목명 자동완성 (KRX + NASDAQ 전 종목 로컬 검색), 매수/매도 처리 |
| **현재가 동기화** | 버튼 한 번에 모든 보유 종목 현재가 + USD/KRW 환율 갱신 |
| **다크/라이트 모드** | 토글 전환 |

---

## 스크린샷

> 이곳에 스크린샷을 추가하세요.

---

## 스택

| 항목 | 내용 |
|------|------|
| 프론트 | React 18 + Vite 5 |
| 백엔드 | Python 3 + FastAPI + Uvicorn |
| DB | SQLite3 (`server/stockport.db`) |
| 시세/환율 | [Toss Open API](https://openapi.tossinvest.com) |
| 스타일 | CSS 변수 + 인라인 스타일 (외부 UI 라이브러리 없음) |

---

## 파일 구조

```
server/
  main.py                # FastAPI 앱 + 전체 API 라우트 (포트 3001)
  db.py                  # SQLite 연결 + 스키마 초기화
  toss_client.py         # Toss Open API 클라이언트 (시세 + 환율)
  ticker_sync.py         # KRX/NASDAQ/OTHER 종목 파일 파서
  ticker_info/           # 종목 파일 보관 폴더 (날짜별 하위 폴더)
  stockport.db           # SQLite DB 파일 (gitignore)

src/
  index.css              # CSS 변수 (테마 토큰) + 글로벌 리셋
  main.jsx               # React 진입점
  App.jsx                # 탭/테마/모달 상태 관리 + 레이아웃
  data.js                # 하드코딩 샘플 데이터 (API 연동 전 임시)
  components/
    Header.jsx           # 상단 네비 — 탭 + 현재가 동기화 버튼 + 테마 토글
    SummaryCards.jsx     # 요약 카드 4개 (원화/달러 포지션, 총 평가, 환율)
    Heatmap.jsx          # Squarified Treemap + 호버 툴팁
    HoldingsTable.jsx    # 보유 종목 테이블
    TransactionTable.jsx # 거래내역 필터 바 + 검색 + 테이블
    AddTransactionModal.jsx  # 거래 추가 모달
```

---

## 설치 및 실행

### 1. 사전 준비

- Node.js 18+
- Python 3.11+
- [Toss Open API](https://openapi.tossinvest.com) 발급 키 (`client_id`, `client_secret`)

### 2. 저장소 클론

```bash
git clone https://github.com/your-username/stock-port.git
cd stock-port
```

### 3. 환경 변수 설정

프로젝트 루트에 `.env` 파일을 생성합니다.

```bash
# .env
API_KEY=your_toss_client_id
SECRETE_KEY=your_toss_client_secret
```

> Toss Open API 키는 [토스증권 개발자 포털](https://openapi.tossinvest.com)에서 발급받을 수 있습니다.

### 4. 프론트 의존성 설치

```bash
npm install
```

### 5. Python 가상환경 세팅

```bash
python3 -m venv venv
venv/bin/pip install -r requirements.txt
```

### 6. 서버 실행

터미널 두 개를 열고 각각 실행합니다.

```bash
# 터미널 1 — 백엔드 API (http://localhost:3001)
npm run server

# 터미널 2 — 프론트 개발 서버 (http://localhost:5173)
npm run dev
```

---

## API 엔드포인트

| 메서드 | 경로 | 동작 |
|--------|------|------|
| GET | `/api/holdings` | 보유 종목 전체 조회 (ret, valKRW 계산 포함) |
| POST | `/api/holdings` | 종목 추가/수정 (upsert) |
| PATCH | `/api/holdings/:ticker/price` | 현재가 수동 업데이트 |
| GET | `/api/transactions` | 거래내역 전체 조회 (날짜 내림차순) |
| POST | `/api/transactions` | 거래 추가 (holdings 자동 반영) |
| POST | `/api/sync` | Toss API로 전 종목 현재가 + 환율 갱신 |
| GET | `/api/ticker-master/search` | 종목 검색 (`?q=삼성`) |
| GET | `/api/settings/:key` | 설정값 조회 |
| PUT | `/api/settings/:key` | 설정값 저장 |

---

## DB 스키마

```sql
-- 보유 종목
CREATE TABLE holdings (
  ticker        TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  currency      TEXT NOT NULL CHECK(currency IN ('KRW', 'USD')),
  avg_price     REAL NOT NULL,
  qty           REAL NOT NULL,
  current_price REAL NOT NULL DEFAULT 0
);

-- 거래 내역
CREATE TABLE transactions (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  date     TEXT NOT NULL,          -- YYYY-MM-DD
  ticker   TEXT NOT NULL,
  name     TEXT NOT NULL,
  side     TEXT NOT NULL CHECK(side IN ('BUY', 'SELL')),
  qty      REAL NOT NULL,
  price    REAL NOT NULL,
  currency TEXT NOT NULL CHECK(currency IN ('KRW', 'USD')),
  total    REAL NOT NULL,
  memo     TEXT NOT NULL DEFAULT ''
);

-- 종목 마스터 (자동 로드)
CREATE TABLE ticker_master (
  ticker   TEXT PRIMARY KEY,
  name     TEXT NOT NULL,
  market   TEXT NOT NULL,
  currency TEXT NOT NULL
);

-- 앱 설정 (key-value)
CREATE TABLE settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
```

`ret`(수익률)과 `valKRW`(원화 환산 평가금액)은 저장하지 않고 API 응답 시 실시간 계산합니다.

---

## 라이선스

MIT
