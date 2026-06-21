# 우상향

Bloomberg/Finviz 스타일의 개인 주식 포트폴리오 트래커. 국내주(KRX)와 미국주(NASDAQ) 통합 관리, 다크 모드 기본.

---
![Overview](src/assets/woosanghyang-overview.png)


## 왜 만들었나

가계부를 엑셀이나 여러 앱에 나누어 기록하다 보면 현금 같은 자산군을 새로 추가할 때마다 수식을 고치거나, 서비스가 정해 둔 자산군 설정 안에서만 관리해야 하는 답답함이 생긴다. 증권사 앱은 단일 계좌만 정확히 보여주고 타 증권사 자산에는 2영업일가량의 지연이 생길 수 있으며, 일부 앱은 수익률과 평균단가 계산도 기대만큼 정확하지 않다. 반면 스프레드시트는 현재가를 직접 입력해야 해 실시간 연동이 어렵다. 가계부와 투자 자산을 한곳에서 관리하면서 국내·미국 주식의 실시간 시세와 환율을 반영하고, 모든 증권사 자산의 비중을 히트맵과 통계로 직관적으로 파악하고 싶어 직접 만들었다.

- 외부 SaaS 없이 로컬에서 완전히 자기 자신의 데이터를 소유
- 현금·예적금 등 자산군을 직접 구성하고, 수입·지출·입출금 내역을 가계부로 통합 관리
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
TOSS_EXPIRATION_DATE="YYYY-MM-DD HH:MM"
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

## 라이선스

[MIT](LICENSE)
