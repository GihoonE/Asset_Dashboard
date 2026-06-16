import { useState } from 'react'

const inputStyle = {
  width: '100%',
  background: 'var(--bg)',
  border: '1px solid var(--border)',
  borderRadius: 8,
  padding: '10px 12px',
  color: 'var(--text)',
  fontSize: 14,
  outline: 'none',
}
const labelStyle = { fontSize: 12, color: 'var(--muted)', marginBottom: 7, display: 'block' }

export default function AddTransactionModal({ onClose, onSave }) {
  const [form, setForm] = useState({
    ticker: '',
    currency: 'KRW',
    side: 'BUY',
    date: '2025-06-15',
    qty: '',
    price: '',
    memo: '',
  })
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))

  const curBtn = (active) => ({
    padding: '6px 12px',
    borderRadius: 6,
    border: 'none',
    cursor: 'pointer',
    fontSize: 12,
    fontWeight: 600,
    background: active ? 'var(--accent)' : 'transparent',
    color: active ? '#fff' : 'var(--muted)',
  })
  const sideBtn = (side) => {
    const sel = form.side === side
    const isBuy = side === 'BUY'
    return {
      flex: 1,
      padding: 10,
      borderRadius: 8,
      cursor: 'pointer',
      fontSize: 14,
      fontWeight: 700,
      background: sel ? (isBuy ? 'var(--up)' : 'var(--down)') : 'transparent',
      color: sel ? (isBuy ? '#062e22' : '#fff') : 'var(--muted)',
      border: sel ? `1px solid ${isBuy ? 'var(--up)' : 'var(--down)'}` : '1px solid var(--border)',
    }
  }

  const handleSave = () => {
    const qty = parseFloat(form.qty) || 0
    const price = parseFloat(form.price) || 0
    const isK = form.currency === 'KRW'
    const total = qty * price
    const fmtP = isK
      ? '₩' + Math.round(price).toLocaleString()
      : '$' + price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    const fmtT = isK
      ? '₩' + Math.round(total).toLocaleString()
      : '$' + total.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    onSave({
      date: form.date.replace(/-/g, '.'),
      ticker: form.ticker || '—',
      name: isK ? '직접 입력' : 'Manual entry',
      side: form.side,
      qty: qty + '주',
      price: fmtP,
      total: fmtT,
      memo: form.memo || '',
    })
  }

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.62)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 60,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 460,
          maxWidth: '92vw',
          background: 'var(--panel2)',
          border: '1px solid var(--border)',
          borderRadius: 16,
          padding: 26,
          boxShadow: '0 24px 70px rgba(0,0,0,0.55)',
        }}
      >
        <div style={{ fontSize: 19, fontWeight: 700, marginBottom: 22 }}>거래 추가</div>

        <div style={{ marginBottom: 16 }}>
          <label style={labelStyle}>종목 티커</label>
          <div style={{ display: 'flex', gap: 10 }}>
            <input
              value={form.ticker}
              onChange={(e) => set({ ticker: e.target.value })}
              placeholder="AAPL, 005930"
              style={{ ...inputStyle, flex: 1 }}
            />
            <div
              style={{
                display: 'flex',
                gap: 4,
                background: 'var(--bg)',
                border: '1px solid var(--border)',
                borderRadius: 8,
                padding: 3,
              }}
            >
              <button style={curBtn(form.currency === 'KRW')} onClick={() => set({ currency: 'KRW' })}>
                KRW
              </button>
              <button style={curBtn(form.currency === 'USD')} onClick={() => set({ currency: 'USD' })}>
                USD
              </button>
            </div>
          </div>
        </div>

        <div style={{ marginBottom: 16 }}>
          <label style={labelStyle}>구분</label>
          <div style={{ display: 'flex', gap: 10 }}>
            <button style={sideBtn('BUY')} onClick={() => set({ side: 'BUY' })}>
              BUY
            </button>
            <button style={sideBtn('SELL')} onClick={() => set({ side: 'SELL' })}>
              SELL
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 14, marginBottom: 16 }}>
          <div style={{ flex: 1 }}>
            <label style={labelStyle}>날짜</label>
            <input type="date" value={form.date} onChange={(e) => set({ date: e.target.value })} style={inputStyle} />
          </div>
          <div style={{ flex: 1 }}>
            <label style={labelStyle}>수량</label>
            <input
              type="number"
              value={form.qty}
              onChange={(e) => set({ qty: e.target.value })}
              placeholder="0"
              style={inputStyle}
            />
          </div>
        </div>

        <div style={{ marginBottom: 16 }}>
          <label style={labelStyle}>단가</label>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              background: 'var(--bg)',
              border: '1px solid var(--border)',
              borderRadius: 8,
              padding: '0 12px',
            }}
          >
            <span style={{ color: 'var(--muted)', fontSize: 14, marginRight: 8 }}>
              {form.currency === 'KRW' ? '₩' : '$'}
            </span>
            <input
              type="number"
              value={form.price}
              onChange={(e) => set({ price: e.target.value })}
              placeholder="0"
              style={{ flex: 1, background: 'transparent', border: 'none', padding: '10px 0', color: 'var(--text)', fontSize: 14, outline: 'none' }}
            />
          </div>
        </div>

        <div style={{ marginBottom: 22 }}>
          <label style={labelStyle}>메모 (거래일지)</label>
          <textarea
            value={form.memo}
            onChange={(e) => set({ memo: e.target.value })}
            placeholder="매수/매도 이유, 시장 상황, 전략 등..."
            style={{ ...inputStyle, height: 74, resize: 'none', lineHeight: 1.5 }}
          />
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <button
            onClick={onClose}
            style={{
              background: 'transparent',
              border: '1px solid var(--border)',
              color: 'var(--text)',
              borderRadius: 8,
              padding: '10px 18px',
              fontSize: 14,
              fontWeight: 600,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            취소
          </button>
          <button
            onClick={handleSave}
            style={{
              background: 'var(--accent)',
              border: 'none',
              color: '#fff',
              borderRadius: 8,
              padding: '10px 22px',
              fontSize: 14,
              fontWeight: 600,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            저장
          </button>
        </div>
      </div>
    </div>
  )
}
