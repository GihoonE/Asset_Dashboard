import { memo } from 'react'

const GRID = '90px 1fr 130px 130px 90px 80px 150px 152px'

export default memo(function HoldingsTable({ holdings, onAdd }) {
  const totalValKRW = holdings.reduce((s, h) => s + h.valKRW, 0) || 1

  const rows = [...holdings]
    .sort((a, b) => b.valKRW - a.valKRW)
    .map((h) => {
      const isKRW = h.currency === 'KRW'
      return {
        ...h,
        displayPrice: isKRW
          ? `₩${Math.round(h.current_price).toLocaleString('ko-KR')}`
          : `$${h.current_price.toFixed(2)}`,
        displayAvg: isKRW
          ? `₩${Math.round(h.avg_price).toLocaleString('ko-KR')}`
          : `$${h.avg_price.toFixed(2)}`,
        valLabel: isKRW
          ? `₩${Math.round(h.qty * h.current_price).toLocaleString('ko-KR')}`
          : `$${(h.qty * h.current_price).toFixed(2)}`,
        weight: (h.valKRW / totalValKRW) * 100,
      }
    })

  return (
    <div
      style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        minHeight: 0,
        padding: '16px 22px 22px',
      }}
    >
      <div
        style={{
          flex: 1,
          background: 'var(--panel)',
          border: '1px solid var(--border)',
          borderRadius: 12,
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {/* 컬럼 헤더 */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: GRID,
            padding: '0 18px',
            height: 40,
            alignItems: 'center',
            borderBottom: '1px solid var(--border)',
            flexShrink: 0,
          }}
        >
          {['비중', '종목', '현재가', '평균단가', '수익률', '수량', '평가금액', ''].map((col) => (
            <div
              key={col}
              style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600, letterSpacing: '0.04em' }}
            >
              {col}
            </div>
          ))}
        </div>

        {/* 데이터 rows */}
        <div style={{ overflowY: 'auto', flex: 1 }}>
          {rows.length === 0 ? (
            <div
              style={{
                padding: '60px 0',
                textAlign: 'center',
                color: 'var(--muted)',
                fontSize: 14,
              }}
            >
              보유 종목이 없습니다
            </div>
          ) : (
            rows.map((r) => <HoldingRow key={r.ticker} r={r} onAdd={onAdd} />)
          )}
        </div>
      </div>
    </div>
  )
})

function HoldingRow({ r, onAdd }) {
  const up = r.ret >= 0
  // KRX ETF는 0131V0 같이 숫자 외 문자 포함 가능 → currency로 판별
  const isNum = r.currency === 'KRW'

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: GRID,
        padding: '0 18px',
        height: 58,
        alignItems: 'center',
        borderBottom: '1px solid var(--border)',
      }}
    >
      {/* 비중 */}
      <div style={{ paddingRight: 14 }}>
        <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text)', marginBottom: 4 }}>
          {r.weight.toFixed(1)}%
        </div>
        <div style={{ height: 3, background: 'var(--border)', borderRadius: 99 }}>
          <div
            style={{
              height: '100%',
              width: `${Math.min(r.weight, 100)}%`,
              background: 'var(--accent)',
              borderRadius: 99,
            }}
          />
        </div>
      </div>

      {/* 종목 */}
      <div>
        <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)' }}>
          {isNum ? r.name : r.ticker}
        </div>
        <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>
          {isNum ? r.ticker : r.name}
        </div>
      </div>

      {/* 현재가 */}
      <div style={{ fontSize: 13, color: 'var(--text)' }}>{r.displayPrice}</div>

      {/* 평균단가 */}
      <div style={{ fontSize: 13, color: 'var(--muted)' }}>{r.displayAvg}</div>

      {/* 수익률 */}
      <div style={{ fontSize: 13, fontWeight: 700, color: up ? 'var(--up)' : 'var(--down)' }}>
        {(up ? '+' : '') + r.ret.toFixed(2)}%
      </div>

      {/* 수량 */}
      <div style={{ fontSize: 13, color: 'var(--text)' }}>{r.qty}주</div>

      {/* 평가금액 */}
      <div style={{ fontSize: 13, color: 'var(--text)' }}>{r.valLabel}</div>

      {/* 추가 / 축소 */}
      <div style={{ display: 'flex', gap: 8 }}>
        <button
          onClick={() => onAdd({ ticker: r.ticker, name: r.name, currency: r.currency, side: 'BUY' })}
          style={{
            padding: '6px 16px',
            borderRadius: 6,
            border: 'none',
            background: 'var(--up)',
            color: '#062e22',
            fontSize: 12,
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          추가
        </button>
        <button
          onClick={() => onAdd({ ticker: r.ticker, name: r.name, currency: r.currency, side: 'SELL' })}
          style={{
            padding: '6px 16px',
            borderRadius: 6,
            border: '1px solid var(--down)',
            background: 'transparent',
            color: 'var(--down)',
            fontSize: 12,
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          축소
        </button>
      </div>
    </div>
  )
}
