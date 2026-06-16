const cards = [
  { label: '원화 포지션', value: '₩12,340,000', sub: '+3.2%\u00a0\u00a0+₩384,000', subColor: 'var(--up)' },
  { label: '달러 포지션', value: '$3,200.00', sub: '-1.1%\u00a0\u00a0-$35.20', subColor: 'var(--down)' },
  { label: '총 평가 (₩)', value: '₩16,668,000', sub: '환율 1,334원 적용', subColor: 'var(--muted)', note: true },
  { label: '총 평가 ($)', value: '$12,740.00', sub: '환율 1,334원 적용', subColor: 'var(--muted)', note: true },
]

export default function SummaryCards() {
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
          <div style={{ fontSize: 26, fontWeight: 700, letterSpacing: '-0.02em' }}>{c.value}</div>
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
}
