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
const comma = (value) => value === '' ? '' : value.replace(/,/g, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',')

export default function BudgetFlowModal({ accountId, accountName, type, onClose, onSave, flowId, initialData }) {
  const isEditMode = !!flowId
  const isDeposit = type === 'DEPOSIT'
  const [form, setForm] = useState({
    amount: initialData?.amount?.toString() ?? '',
    date: initialData?.date ?? new Date().toISOString().slice(0, 10),
    memo: initialData?.memo ?? '',
  })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const set = (patch) => setForm((f) => ({ ...f, ...patch }))

  const handleSave = async () => {
    const amount = parseFloat(form.amount)
    if (!amount || amount <= 0) { setError('금액을 입력해주세요.'); return }
    setSaving(true)
    setError('')
    try {
      const url = isEditMode
        ? `/api/budget/accounts/${accountId}/flows/${flowId}`
        : `/api/budget/accounts/${accountId}/flows`
      const res = await fetch(url, {
        method: isEditMode ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type, amount, date: form.date, memo: form.memo }),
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
      style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.62)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 60 }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 380, maxWidth: '92vw',
          background: 'var(--panel2)',
          border: '1px solid var(--border)',
          borderRadius: 16, padding: 26,
          boxShadow: '0 24px 70px rgba(0,0,0,0.55)',
        }}
      >
        <div style={{ fontSize: 19, fontWeight: 700, marginBottom: 4 }}>
          {isDeposit ? (isEditMode ? '입금 수정' : '입금') : (isEditMode ? '출금 수정' : '출금')}
        </div>
        <div style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 22 }}>{accountName}</div>

        <div style={{ marginBottom: 16 }}>
          <label style={labelStyle}>금액</label>
          <div style={{
            display: 'flex', alignItems: 'center',
            background: 'var(--bg)', border: '1px solid var(--border)',
            borderRadius: 8, padding: '0 12px',
          }}>
            <span style={{ color: 'var(--muted)', fontSize: 14, marginRight: 8 }}>₩</span>
            <input
              autoFocus
              inputMode="numeric"
              value={comma(form.amount)}
              onChange={(e) => set({ amount: e.target.value.replace(/,/g, '') })}
              placeholder="0"
              style={{ flex: 1, background: 'transparent', border: 'none', padding: '10px 0', color: 'var(--text)', fontSize: 14, outline: 'none' }}
            />
          </div>
        </div>

        <div style={{ marginBottom: 16 }}>
          <label style={labelStyle}>날짜</label>
          <input type="date" value={form.date} onChange={(e) => set({ date: e.target.value })} style={inputStyle} />
        </div>

        <div style={{ marginBottom: 22 }}>
          <label style={labelStyle}>{isDeposit ? '출처' : '용도'}</label>
          <input
            type="text"
            value={form.memo}
            onChange={(e) => set({ memo: e.target.value })}
            onKeyDown={(e) => e.key === 'Enter' && handleSave()}
            placeholder={isDeposit ? '급여, 이자, 부수입...' : '생활비, 경조사, 이체...'}
            style={inputStyle}
          />
        </div>

        {error && <div style={{ fontSize: 13, color: 'var(--down)', marginBottom: 12 }}>{error}</div>}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <button
            onClick={onClose}
            style={{
              background: 'transparent', border: '1px solid var(--border)',
              color: 'var(--text)', borderRadius: 8, padding: '10px 18px',
              fontSize: 14, fontWeight: 600, cursor: 'pointer',
            }}
          >취소</button>
          <button
            onClick={handleSave}
            disabled={saving}
            style={{
              background: isDeposit ? 'var(--up)' : 'var(--down)',
              border: 'none',
              color: isDeposit ? '#062e22' : '#fff',
              borderRadius: 8, padding: '10px 22px',
              fontSize: 14, fontWeight: 700,
              cursor: saving ? 'not-allowed' : 'pointer',
              opacity: saving ? 0.6 : 1,
            }}
          >{saving ? '저장 중...' : (isDeposit ? '입금 저장' : '출금 저장')}</button>
        </div>
      </div>
    </div>
  )
}
