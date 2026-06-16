import { memo, useMemo } from 'react'

const fKRW = (n) => '₩' + Math.round(Math.abs(n)).toLocaleString('ko-KR')
const fUSD = (n) => '$' + Math.abs(n).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const fPct = (n) => (n >= 0 ? '+' : '') + n.toFixed(2) + '%'
const sign = (n) => (n >= 0 ? '+' : '-')
const color = (n) => (n >= 0 ? 'var(--up)' : 'var(--down)')

export default memo(function SummaryCards({ holdings = [], usdKrw = 1334 }) {
  const krw = useMemo(() => {
    const h = holdings.filter((h) => h.currency === 'KRW')
    const val = h.reduce((s, h) => s + h.qty * h.current_price, 0)
    const cost = h.reduce((s, h) => s + h.qty * h.avg_price, 0)
    const pnl = val - cost
    return { val, cost, pnl, pct: cost ? (pnl / cost) * 100 : 0 }
  }, [holdings])

  const usd = useMemo(() => {
    const h = holdings.filter((h) => h.currency === 'USD')
    const val = h.reduce((s, h) => s + h.qty * h.current_price, 0)
    const cost = h.reduce((s, h) => s + h.qty * h.avg_price, 0)
    const pnl = val - cost
    return { val, cost, pnl, pct: cost ? (pnl / cost) * 100 : 0 }
  }, [holdings])

  const total = useMemo(() => {
    const val = krw.val + usd.val * usdKrw
    const cost = krw.cost + usd.cost * usdKrw
    const pnl = val - cost
    return { val, pnl, pct: cost ? (pnl / cost) * 100 : 0 }
  }, [krw, usd, usdKrw])

  const cards = [
    {
      label: '원화 포지션',
      value: fKRW(krw.val),
      valueColor: 'var(--text)',
      sub: `${fPct(krw.pct)}  ${sign(krw.pnl)}${fKRW(krw.pnl)}`,
      subColor: color(krw.pnl),
    },
    {
      label: '달러 포지션',
      value: fUSD(usd.val),
      valueColor: 'var(--text)',
      sub: `${fPct(usd.pct)}  ${sign(usd.pnl)}${fUSD(usd.pnl)}`,
      subColor: color(usd.pnl),
    },
    {
      label: '총 평가 (₩)',
      value: fKRW(total.val),
      valueColor: 'var(--text)',
      sub: `환율 ${Math.round(usdKrw).toLocaleString('ko-KR')}원 적용`,
      subColor: 'var(--muted)',
      note: true,
    },
    {
      label: '총 손익',
      value: sign(total.pnl) + fKRW(total.pnl),
      valueColor: color(total.pnl),
      sub: fPct(total.pct),
      subColor: color(total.pnl),
    },
  ]

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14, flexShrink: 0 }}>
      {cards.map((c) => (
        <div
          key={c.label}
          style={{
            background: 'var(--panel)',
            border: '1px solid var(--border)',
            borderRadius: 12,
            padding: '16px 18px',
          }}
        >
          <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 10 }}>{c.label}</div>
          <div style={{ fontSize: 26, fontWeight: 700, letterSpacing: '-0.02em', color: c.valueColor }}>
            {c.value}
          </div>
          <div
            style={{
              fontSize: c.note ? 12 : 13,
              fontWeight: c.note ? 400 : 600,
              color: c.subColor,
              marginTop: c.note ? 9 : 8,
            }}
          >
            {c.sub}
          </div>
        </div>
      ))}
    </div>
  )
})
