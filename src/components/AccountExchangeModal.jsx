import { useState, useMemo } from 'react'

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

export default function AccountExchangeModal({ accountId, accountName, onClose, onSave, exchangeId, initialData, accountData }) {
  const isEditMode = !!exchangeId
  const [direction, setDirection] = useState(
    initialData ? (initialData.from_currency === 'KRW' ? 'KRW_TO_USD' : 'USD_TO_KRW') : 'KRW_TO_USD'
  )
  const [fromAmount, setFromAmount] = useState(initialData?.from_amount?.toString() ?? '')
  const [rate, setRate] = useState(initialData?.rate?.toString() ?? '')
  const [date, setDate] = useState(initialData?.date ?? new Date().toISOString().slice(0, 10))
  const [memo, setMemo] = useState(initialData?.memo ?? '')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const isKrwToUsd = direction === 'KRW_TO_USD'
  const fromCur = isKrwToUsd ? 'KRW' : 'USD'
  const toCur = isKrwToUsd ? 'USD' : 'KRW'
  const fromSym = isKrwToUsd ? '₩' : '$'
  const toSym = isKrwToUsd ? '$' : '₩'

  const from = parseFloat(fromAmount) || 0
  const r = parseFloat(rate) || 0

  // 받는 금액 자동 계산
  const toAmount = useMemo(() => {
    if (!from || !r) return null
    return isKrwToUsd ? from / r : from * r
  }, [from, r, isKrwToUsd])

  const fmtTo = (n) => {
    if (n == null) return '—'
    return toCur === 'USD'
      ? `$${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
      : `₩${Math.round(n).toLocaleString('ko-KR')}`
  }

  const dirBtn = (dir, label) => ({
    style: {
      flex: 1, padding: '10px 0', borderRadius: 8, cursor: 'pointer',
      fontSize: 14, fontWeight: 700,
      background: direction === dir ? 'var(--accent)' : 'transparent',
      color: direction === dir ? '#fff' : 'var(--muted)',
      border: direction === dir ? '1px solid var(--accent)' : '1px solid var(--border)',
    },
    onClick: () => { setDirection(dir); setFromAmount(''); setError('') },
    children: label,
  })

  const handleSave = async () => {
    if (!from || from <= 0) { setError('금액을 입력해주세요.'); return }
    if (!r || r <= 0) { setError('환율을 입력해주세요.'); return }
    setSaving(true)
    setError('')
    try {
      const url = isEditMode
        ? `/api/accounts/${accountId}/exchanges/${exchangeId}`
        : `/api/accounts/${accountId}/exchanges`
      const res = await fetch(url, {
        method: isEditMode ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from_amount: from,
          from_currency: fromCur,
          to_amount: toAmount,
          to_currency: toCur,
          rate: r,
          date,
          memo,
        }),
      })
      if (!res.ok) {
        const err = await res.json()
        setError(err.detail || '저장 실패')
        return
      }
      onSave()
    } catch {
      setError('네트워크 오류가 발생했습니다.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      onClick={onClose}
      style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.62)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 70 }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 420, maxWidth: '92vw',
          background: 'var(--panel2)',
          border: '1px solid var(--border)',
          borderRadius: 16, padding: 26,
          boxShadow: '0 24px 70px rgba(0,0,0,0.55)',
        }}
      >
        <div style={{ fontSize: 19, fontWeight: 700, marginBottom: 4 }}>{isEditMode ? '환전 수정' : '환전'}</div>
        <div style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 22 }}>{accountName}</div>

        {/* 방향 */}
        <div style={{ marginBottom: 16 }}>
          <label style={labelStyle}>방향</label>
          <div style={{ display: 'flex', gap: 10 }}>
            <button {...dirBtn('KRW_TO_USD', '원화 → 달러')} />
            <button {...dirBtn('USD_TO_KRW', '달러 → 원화')} />
          </div>
          {/* 보유 잔액 힌트 (수정 모드 제외) */}
          {!isEditMode && accountData && (
            <div style={{ marginTop: 8, fontSize: 12, color: 'var(--muted)' }}>
              {isKrwToUsd
                ? `보유 원화: ₩${Math.round(accountData.krw_realized).toLocaleString('ko-KR')}`
                : `보유 달러: $${accountData.usd_realized.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
            </div>
          )}
        </div>

        {/* 금액 */}
        <div style={{ marginBottom: 16 }}>
          <label style={labelStyle}>{isKrwToUsd ? '원화 금액' : '달러 금액'}</label>
          <div style={{ display: 'flex', alignItems: 'center', background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 8, padding: '0 12px' }}>
            <span style={{ color: 'var(--muted)', fontSize: 14, marginRight: 8 }}>{fromSym}</span>
            <input
              type="number"
              value={fromAmount}
              onChange={(e) => { setFromAmount(e.target.value); setError('') }}
              placeholder="0"
              style={{ flex: 1, background: 'transparent', border: 'none', padding: '10px 0', color: 'var(--text)', fontSize: 14, outline: 'none' }}
            />
          </div>
        </div>

        {/* 환율 */}
        <div style={{ marginBottom: 16 }}>
          <label style={labelStyle}>환율 (1 USD = ₩)</label>
          <div style={{ display: 'flex', alignItems: 'center', background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 8, padding: '0 12px' }}>
            <span style={{ color: 'var(--muted)', fontSize: 14, marginRight: 8 }}>₩</span>
            <input
              type="number"
              value={rate}
              onChange={(e) => { setRate(e.target.value); setError('') }}
              placeholder="1350"
              style={{ flex: 1, background: 'transparent', border: 'none', padding: '10px 0', color: 'var(--text)', fontSize: 14, outline: 'none' }}
            />
          </div>
        </div>

        {/* 받는 금액 미리보기 */}
        <div style={{
          background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 8,
          padding: '12px 14px', marginBottom: 16,
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        }}>
          <span style={{ fontSize: 12, color: 'var(--muted)' }}>받는 금액</span>
          <span style={{ fontSize: 16, fontWeight: 700, color: toAmount ? 'var(--up)' : 'var(--muted)' }}>
            {fmtTo(toAmount)}
          </span>
        </div>

        {/* 날짜 */}
        <div style={{ marginBottom: 16 }}>
          <label style={labelStyle}>날짜</label>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={inputStyle} />
        </div>

        {/* 메모 */}
        <div style={{ marginBottom: 22 }}>
          <label style={labelStyle}>메모 (선택)</label>
          <input
            type="text"
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSave()}
            placeholder="환전 은행, 환전소..."
            style={inputStyle}
          />
        </div>

        {error && <div style={{ fontSize: 13, color: 'var(--down)', marginBottom: 12 }}>{error}</div>}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <button
            onClick={onClose}
            style={{ background: 'transparent', border: '1px solid var(--border)', color: 'var(--text)', borderRadius: 8, padding: '10px 18px', fontSize: 14, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }}
          >취소</button>
          <button
            onClick={handleSave}
            disabled={saving || !toAmount}
            style={{ background: 'var(--accent)', border: 'none', color: '#fff', borderRadius: 8, padding: '10px 22px', fontSize: 14, fontWeight: 700, cursor: (saving || !toAmount) ? 'not-allowed' : 'pointer', opacity: (saving || !toAmount) ? 0.6 : 1, whiteSpace: 'nowrap' }}
          >{saving ? '저장 중...' : '환전 저장'}</button>
        </div>
      </div>
    </div>
  )
}
