# StockPort

주식 포트폴리오 대시보드 — React + Vite. 다크 모드 기본, Finviz 스타일 히트맵 트리맵, 거래내역/거래일지.

## 실행

```bash
npm install
npm run dev      # 개발 서버 (http://localhost:5173)
npm run build    # 프로덕션 빌드 → dist/
npm run preview  # 빌드 결과 미리보기
```

## 구조

```
index.html                       Inter + Pretendard 폰트 로드, #root
src/
  main.jsx                       React 진입점
  index.css                      테마 CSS 변수(다크/라이트) + 리셋
  data.js                        보유 종목 holdings + 초기 거래내역
  App.jsx                        상태(탭/테마/필터/검색/모달) + 레이아웃
  components/
    Header.jsx                   로고 · 탭 · 테마 토글
    SummaryCards.jsx             요약 카드 4개
    Heatmap.jsx                  squarified treemap + 호버 툴팁/입체 효과
    TransactionTable.jsx         필터 바 + 검색 + 거래 테이블 (첫 진입/전량 매도 태그)
    AddTransactionModal.jsx      거래 추가 모달
```

## 메모

- 테마는 `.app[data-theme]` + CSS 변수로 전환 (`src/index.css`).
- 히트맵 박스 크기 = `valKRW`(원화 환산 평가금액) 비중, 색상 = `ret`(평균단가 대비 수익률 %).
- 거래 태그: 종목별 최초 매수 → `첫 진입`, 최종 매도 → `전량 매도`.
- 거래는 현재 메모리 상태로만 관리됨 (새로고침 시 초기화). 영속화하려면 `localStorage` 또는 API 연동을 `App.jsx`의 `transactions` 상태에 추가.
