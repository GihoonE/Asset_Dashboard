// 보유 종목 — 박스 크기는 valKRW(원화 환산 평가금액), 색상은 ret(평균단가 대비 수익률 %)
export const holdings = [
  { ticker: '005930', name: '삼성전자', price: '₩83,200', ret: 3.24, valKRW: 3161600, valLabel: '₩3,161,600', avg: '₩80,590', qty: '38주' },
  { ticker: 'AAPL', name: 'Apple Inc.', price: '$189.50', ret: 3.24, valKRW: 2275137, valLabel: '$1,705.50', avg: '$183.55', qty: '9주' },
  { ticker: '000660', name: 'SK하이닉스', price: '₩178,500', ret: 5.8, valKRW: 2142000, valLabel: '₩2,142,000', avg: '₩168,710', qty: '12주' },
  { ticker: 'NVDA', name: 'NVIDIA Corp.', price: '$1,180.20', ret: 8.4, valKRW: 1574387, valLabel: '$1,180.20', avg: '$1,088.74', qty: '1주' },
  { ticker: '035420', name: 'NAVER', price: '₩201,000', ret: -2.3, valKRW: 1407000, valLabel: '₩1,407,000', avg: '₩205,730', qty: '7주' },
  { ticker: 'TSLA', name: 'Tesla Inc.', price: '$248.50', ret: -4.1, valKRW: 1326196, valLabel: '$994.00', avg: '$259.12', qty: '4주' },
  { ticker: 'MSFT', name: 'Microsoft Corp.', price: '$441.00', ret: 1.8, valKRW: 1176588, valLabel: '$882.00', avg: '$433.20', qty: '2주' },
  { ticker: '035720', name: '카카오', price: '₩42,300', ret: -6.2, valKRW: 930600, valLabel: '₩930,600', avg: '₩45,100', qty: '22주' },
  { ticker: 'AMD', name: 'Adv. Micro Devices', price: '$162.30', ret: -1.2, valKRW: 866033, valLabel: '$649.20', avg: '$164.27', qty: '4주' },
  { ticker: '005380', name: '현대차', price: '₩238,000', ret: 1.1, valKRW: 714000, valLabel: '₩714,000', avg: '₩235,410', qty: '3주' },
  { ticker: 'GOOGL', name: 'Alphabet Inc.', price: '$178.40', ret: 0.4, valKRW: 535200, valLabel: '$535.20', avg: '$177.69', qty: '3주' },
]

export const initialTransactions = [
  { date: '2025.06.12', ticker: 'AAPL', name: 'Apple Inc.', side: 'BUY', qty: '9주', price: '$189.50', total: '$1,705.50', memo: '실적 발표 전 분할매수 — 가이던스 긍정적일 것으로 판단' },
  { date: '2025.06.11', ticker: 'NVDA', name: 'NVIDIA Corp.', side: 'BUY', qty: '1주', price: '$1,180.20', total: '$1,180.20', memo: 'AI 데이터센터 모멘텀 지속, 조정 시마다 추격 매수 전략 유지' },
  { date: '2025.06.10', ticker: '005930', name: '삼성전자', side: 'SELL', qty: '5주', price: '₩83,200', total: '₩416,000', memo: '목표가 도달, 부분 익절 후 현금 비중 확보' },
  { date: '2025.06.09', ticker: '035720', name: '카카오', side: 'BUY', qty: '22주', price: '₩42,300', total: '₩930,600', memo: '낙폭 과대 구간, 저가 분할매수 1차' },
  { date: '2025.06.06', ticker: 'TSLA', name: 'Tesla Inc.', side: 'SELL', qty: '2주', price: '$248.50', total: '$497.00', memo: '변동성 확대, 리스크 관리 차원 비중 축소' },
  { date: '2025.06.05', ticker: '000660', name: 'SK하이닉스', side: 'BUY', qty: '6주', price: '₩178,500', total: '₩1,071,000', memo: 'HBM 수요 기대, 추가 매수' },
  { date: '2025.06.03', ticker: 'MSFT', name: 'Microsoft Corp.', side: 'BUY', qty: '2주', price: '$441.00', total: '$882.00', memo: '클라우드 부문 실적 호조 확인' },
  { date: '2025.06.02', ticker: '035420', name: 'NAVER', side: 'SELL', qty: '3주', price: '₩201,000', total: '₩603,000', memo: '단기 반등 구간 일부 정리' },
  { date: '2025.05.30', ticker: 'AMD', name: 'Adv. Micro Devices', side: 'BUY', qty: '4주', price: '$162.30', total: '$649.20', memo: '데이터센터 비중 확대' },
  { date: '2025.05.28', ticker: '005380', name: '현대차', side: 'BUY', qty: '3주', price: '₩238,000', total: '₩714,000', memo: '배당 + 기업 밸류업 프로그램 기대' },
]
