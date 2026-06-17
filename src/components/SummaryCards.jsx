import { memo, useMemo } from 'react'

const fKRW = (n) => '₩' + Math.round(Math.abs(n)).toLocaleString('ko-KR')
const fUSD = (n) => '$' + Math.abs(n).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const fPct = (n) => (n >= 0 ? '+' : '') + n.toFixed(2) + '%'
const sign = (n) => (n >= 0 ? '+' : '-')
const color = (n) => (n >= 0 ? 'var(--up)' : 'var(--down)')

function Card({ label, value, valueColor, sub, subColor, note, compact }) {
  return (
    <div
      style={{
        background: 'var(--panel)',
        border: '1px solid var(--border)',
        borderRadius: 12,
        padding: compact ? '12px 16px' : '14px 18px',
      }}
    >
      <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: compact ? 7 : 9 }}>{label}</div>
      <div
        style={{
          fontSize: compact ? 20 : 22,
          fontWeight: 700,
          letterSpacing: '-0.02em',
          color: valueColor || 'var(--text)',
          lineHeight: 1.1,
        }}
      >
        {value}
      </div>
      <div
        style={{
          fontSize: note ? 11 : 12,
          fontWeight: note ? 400 : 600,
          color: subColor || 'var(--muted)',
          marginTop: compact ? 5 : 7,
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}
      >
        {sub}
      </div>
    </div>
  )
}

export default memo(function SummaryCards({ holdings = [], usdKrw = 1334, cash = { KRW: 0, USD: 0 } }) {
  // 주식 포지션만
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

  const stockValKrw = useMemo(() => krw.val + usd.val * usdKrw, [krw, usd, usdKrw])

  const total = useMemo(() => {
    const val = stockValKrw
    const cost = krw.cost + usd.cost * usdKrw
    const pnl = val - cost
    return { val, pnl, pct: cost ? (pnl / cost) * 100 : 0 }
  }, [krw, usd, usdKrw, stockValKrw])

  // 현금 포함 자산
  const cashKrw = cash.KRW + cash.USD * usdKrw
  const totalAssets = stockValKrw + cashKrw
  const krwAssets = krw.val + cash.KRW
  const usdAssets = usd.val + cash.USD
  const positionRatio = totalAssets > 0 ? (stockValKrw / totalAssets) * 100 : 0

  const row1 = [
    {
      label: '총 자산',
      value: fKRW(totalAssets),
      sub: `주식 ${fKRW(stockValKrw)} · 현금 ${fKRW(cashKrw)}`,
      note: true,
    },
    {
      label: '원화 자산',
      value: fKRW(krwAssets),
      sub: cash.KRW > 0 ? `주식 ${fKRW(krw.val)} · 현금 ${fKRW(cash.KRW)}` : `주식 ${fKRW(krw.val)}`,
      note: true,
    },
    {
      label: '달러 자산',
      value: fUSD(usdAssets),
      sub: `${fKRW(usdAssets * usdKrw)} · 환율 ${Math.round(usdKrw).toLocaleString('ko-KR')}원`,
      note: true,
    },
    {
      label: '시장 포지션',
      value: positionRatio.toFixed(1) + '%',
      sub: `현금 비중 ${(100 - positionRatio).toFixed(1)}%`,
      note: true,
    },
  ]

  const row2 = [
    {
      label: '원화 포지션',
      value: fKRW(krw.val),
      sub: `${fPct(krw.pct)}  ${sign(krw.pnl)}${fKRW(krw.pnl)}`,
      subColor: color(krw.pnl),
    },
    {
      label: '달러 포지션',
      value: fUSD(usd.val),
      sub: `${fPct(usd.pct)}  ${sign(usd.pnl)}${fUSD(usd.pnl)}`,
      subColor: color(usd.pnl),
    },
    {
      label: '총 평가 (₩)',
      value: fKRW(total.val),
      sub: `환율 ${Math.round(usdKrw).toLocaleString('ko-KR')}원 적용`,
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

  const grid = { display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12 }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, flexShrink: 0 }}>
      <div style={grid}>
        {row1.map((c) => <Card key={c.label} {...c} />)}
      </div>
      <div style={grid}>
        {row2.map((c) => <Card key={c.label} {...c} compact />)}
      </div>
    </div>
  )
})
