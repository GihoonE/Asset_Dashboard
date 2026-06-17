# 우상향

Bloomberg/Finviz 스타일의 개인 주식 포트폴리오 트래커. 국내주(KRX)와 미국주(NASDAQ) 통합 관리, 다크 모드 기본.

---
![Overview](src/assets/woosanghyang-overview.png)


## 왜 만들었나

증권사 앱은 단일 계좌만 정확히 보여주고, 타 증권사의 경우 2 영업일의 딜레이가 발생한다. 또한 특정 어플리케이션의 경우 수익률과 평단가 계산이 정확하지 않는다. 반면 스프레드시트는 현재가를 수동으로 넣어야 한고 실시간 연동이 어렵다는 단점이 있다. 국내/미국 주식을 한 화면에서 보는 동시에 실시간 환율을 반영하여 원화 기준으로 통합하고, 내가 굴리는 모든 증권사의 자산을 한 눈에 히트맵과 통계를 통해 비중을 직관적으로 파악하고 싶어서 직접 만들었다.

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

## 스택

| 항목 | 내용 |
|------|------|
| 프론트 | React 18 + Vite 5 |
| 백엔드 | Python 3 + FastAPI + Uvicorn |
| DB | SQLite3 (`server/stockport.db`) |
| 시세/환율 | [Toss Open API](https://openapi.tossinvest.com) |
| 스타일 | CSS 변수 + 인라인 스타일 (외부 UI 라이브러리 없음) |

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

### 4. 의존성 설치

```bash
npm install
python3 -m venv venv
venv/bin/pip install -r requirements.txt
```

### 5. 서버 실행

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

[MIT](LICENSE)
