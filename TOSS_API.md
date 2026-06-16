# 토스증권 Open API 레퍼런스

Base URL: `https://openapi.tossinvest.com`

---

## 인증

### 토큰 발급
```
POST /oauth2/token
Content-Type: application/x-www-form-urlencoded
```

**요청**
```
grant_type=client_credentials&client_id=xxx&client_secret=yyy
```

**응답**
```json
{
  "access_token": "eyJ...",
  "token_type": "Bearer",
  "expires_in": 86400
}
```

이후 모든 요청에 `Authorization: Bearer {access_token}` 헤더 필수.

---

## 시세

### 현재가 조회
```
GET /api/v1/prices?symbols={symbols}
Authorization: Bearer {access_token}
```

- `symbols`: 콤마 구분, 최대 200개 (예: `005930,000660,AAPL,NVDA`)

**응답**
```json
{
  "result": [
    {
      "symbol": "005930",
      "timestamp": "2026-03-25T09:30:00.123+09:00",
      "lastPrice": "72000",
      "currency": "KRW"
    },
    {
      "symbol": "AAPL",
      "timestamp": "2026-03-25T09:30:00.123-05:00",
      "lastPrice": "189.50",
      "currency": "USD"
    }
  ]
}
```

> `lastPrice`는 문자열로 내려옴 — `parseFloat()` 필요.

---

### 캔들 차트
```
GET /api/v1/candles?symbol={symbol}&interval={interval}&count={count}
Authorization: Bearer {access_token}
```

| 파라미터 | 필수 | 설명 |
|---------|------|------|
| `symbol` | ✅ | 종목 심볼 |
| `interval` | ✅ | `1m` (분봉) / `1d` (일봉) |
| `count` | ❌ | 봉 수 (기본 100, 최대 200) |
| `before` | ❌ | ISO 8601, 페이지네이션 상한 |
| `adjusted` | ❌ | 수정주가 적용 여부 (기본 true) |

**응답**
```json
{
  "result": {
    "candles": [
      {
        "timestamp": "2026-03-25T09:32:00+09:00",
        "openPrice": "72000",
        "highPrice": "72100",
        "lowPrice": "71950",
        "closePrice": "72050",
        "volume": "15200",
        "currency": "KRW"
      }
    ],
    "nextBefore": "2026-03-25T09:31:00+09:00"
  }
}
```

> `nextBefore`를 다음 요청의 `before`로 넘기면 페이지네이션 가능.

---

## 환율

### KRW/USD 환율 조회
```
GET /api/v1/exchange-rate?baseCurrency=USD&quoteCurrency=KRW
Authorization: Bearer {access_token}
```

| 파라미터 | 필수 | 설명 |
|---------|------|------|
| `baseCurrency` | ✅ | `KRW` 또는 `USD` |
| `quoteCurrency` | ✅ | `KRW` 또는 `USD` |
| `dateTime` | ❌ | ISO 8601, 미지정 시 현재 환율 |

**응답**
```json
{
  "result": {
    "baseCurrency": "USD",
    "quoteCurrency": "KRW",
    "rate": "1380.5",
    "midRate": "1375",
    "basisPoint": "40",
    "rateChangeType": "UP",
    "validFrom": "2026-03-25T09:30:00+09:00",
    "validUntil": "2026-03-25T09:31:00+09:00"
  }
}
```

> `rate` 사용 (실거래 환율). `midRate`는 중간 환율.

---

## 종목 정보

### 종목 기본정보
```
GET /api/v1/stocks?symbols={symbols}
Authorization: Bearer {access_token}
```

**응답**
```json
{
  "result": [
    {
      "symbol": "005930",
      "name": "삼성전자",
      "englishName": "SamsungElec",
      "market": "KOSPI",
      "securityType": "STOCK",
      "currency": "KRW",
      "listDate": "1975-06-11",
      "delistDate": null,
      "sharesOutstanding": "5919637922"
    },
    {
      "symbol": "AAPL",
      "name": "Apple Inc.",
      "englishName": "Apple Inc.",
      "market": "NASDAQ",
      "securityType": "STOCK",
      "currency": "USD",
      "listDate": "1980-12-12",
      "delistDate": null,
      "sharesOutstanding": "15115823000"
    }
  ]
}
```

---

## 계좌 (X-Tossinvest-Account 헤더 추가 필요)

### 보유 주식 조회
```
GET /api/v1/holdings
Authorization: Bearer {access_token}
X-Tossinvest-Account: {accountSeq}
```

**응답**
```json
{
  "result": {
    "totalPurchaseAmount": { "krw": "6500000", "usd": "1553" },
    "marketValue": {
      "amount": { "krw": "7200000", "usd": "1785" }
    },
    "profitLoss": {
      "amount": { "krw": "700000", "usd": "232" },
      "rate": "0.1179"
    },
    "dailyProfitLoss": {
      "amount": { "krw": "100000", "usd": "25" },
      "rate": "0.0141"
    },
    "items": [
      {
        "symbol": "005930",
        "name": "삼성전자",
        "marketCountry": "KR",
        "currency": "KRW",
        "quantity": "100",
        "lastPrice": "72000",
        "averagePurchasePrice": "65000",
        "marketValue": {
          "purchaseAmount": "6500000",
          "amount": "7200000"
        },
        "profitLoss": {
          "amount": "700000",
          "rate": "0.1077"
        },
        "dailyProfitLoss": {
          "amount": "100000",
          "rate": "0.0141"
        },
        "cost": {
          "commission": "14400",
          "tax": "135600"
        }
      }
    ]
  }
}
```

> `rate`는 소수점 형태 (0.1077 = 10.77%). UI 표시 시 ×100 필요.

---

## Rate Limit

| 그룹 | 한도 |
|------|------|
| AUTH | 초당 5회 |
| MARKET_DATA (시세) | 초당 10회 |
| MARKET_DATA_CHART (캔들) | 초당 5회 |
| MARKET_INFO (환율/캘린더) | 초당 3회 |
| STOCK (종목정보) | 초당 5회 |
| ASSET (보유주식) | 초당 5회 |

429 응답 시 `Retry-After` 헤더 값(초)만큼 대기 후 재시도.

---

## 에러 응답 형식

```json
{
  "error": {
    "requestId": "01HXYZABCDEFG123456789",
    "code": "invalid-token",
    "message": "토큰이 유효하지 않습니다."
  }
}
```

| 상태코드 | code | 설명 |
|---------|------|------|
| 400 | `invalid-request` | 파라미터 오류 |
| 401 | `invalid-token` | 토큰 유효하지 않음 |
| 401 | `expired-token` | 토큰 만료 |
| 403 | `forbidden` | 권한 부족 |
| 404 | `stock-not-found` | 종목 없음 |
| 429 | `rate-limit-exceeded` | 요청 한도 초과 |
| 500 | `internal-error` | 서버 오류 |
