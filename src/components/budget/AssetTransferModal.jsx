import { useMemo, useState } from 'react'

const inputStyle = { width: '100%', background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 8, padding: '10px 12px', color: 'var(--text)', fontSize: 14, outline: 'none' }
const labelStyle = { display: 'block', marginBottom: 7, color: 'var(--muted)', fontSize: 12 }
const comma = (value) => value === '' ? '' : value.replace(/,/g, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',')

export default function AssetTransferModal({ source, cashAccounts, savingsAccounts, investAccounts, onClose, onSave }) {
  const destinations = useMemo(() => [
    ...cashAccounts.map((a) => ({ kind: 'BUDGET', id: a.id, name: a.name, group: '현금' })),
    ...savingsAccounts.map((a) => ({ kind: 'BUDGET', id: a.id, name: a.name, group: '예적금' })),
    ...investAccounts.map((a) => ({ kind: 'INVEST', id: a.id, name: a.name, group: '투자자산' })),
  ].filter((a) => a.kind !== source.kind || a.id !== source.id), [cashAccounts, savingsAccounts, investAccounts, source])
  const [destinationKey, setDestinationKey] = useState(destinations[0] ? `${destinations[0].kind}:${destinations[0].id}` : '')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10))
  const [memo, setMemo] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const destination = destinations.find((item) => `${item.kind}:${item.id}` === destinationKey)

  const save = async () => {
    const numericAmount = Number(amount)
    if (!destination) { setError('입금 자산을 선택해주세요.'); return }
    if (!numericAmount || numericAmount <= 0) { setError('이체 금액을 입력해주세요.'); return }
    setSaving(true); setError('')
    try {
      const res = await fetch('/api/asset-transfers', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ from_kind: source.kind, from_account_id: source.id, to_kind: destination.kind, to_account_id: destination.id, amount: numericAmount, date, memo }) })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.detail || '이체 저장에 실패했습니다.')
      onSave()
    } catch (err) { setError(err.message) }
    finally { setSaving(false) }
  }

  return <div onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 60, display: 'grid', placeItems: 'center', padding: 16, background: 'rgba(0,0,0,.62)' }}>
    <div onClick={(e) => e.stopPropagation()} style={{ width: 400, maxWidth: '100%', padding: 26, borderRadius: 16, border: '1px solid var(--border)', background: 'var(--panel2)', boxShadow: '0 24px 70px rgba(0,0,0,.55)' }}>
      <div style={{ fontSize: 19, fontWeight: 700 }}>자산 이체</div>
      <div style={{ marginTop: 4, marginBottom: 22, color: 'var(--muted)', fontSize: 13 }}>내 자산 안에서만 이동하며 총자산은 변하지 않습니다.</div>
      <div style={{ marginBottom: 16 }}><label style={labelStyle}>출금 자산</label><div style={{ ...inputStyle, color: 'var(--muted)' }}>{source.group} · {source.name}</div></div>
      <div style={{ marginBottom: 16 }}><label style={labelStyle}>입금 자산</label><select value={destinationKey} onChange={(e) => setDestinationKey(e.target.value)} style={inputStyle}>{['현금', '예적금', '투자자산'].map((group) => { const items = destinations.filter((item) => item.group === group); return items.length ? <optgroup key={group} label={group}>{items.map((item) => <option key={`${item.kind}:${item.id}`} value={`${item.kind}:${item.id}`}>{item.name}</option>)}</optgroup> : null })}</select></div>
      <div style={{ marginBottom: 16 }}><label style={labelStyle}>이체 금액 (원)</label><input autoFocus inputMode="numeric" value={comma(amount)} onChange={(e) => setAmount(e.target.value.replace(/,/g, ''))} placeholder="0" style={inputStyle} /></div>
      <div style={{ marginBottom: 16 }}><label style={labelStyle}>날짜</label><input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={inputStyle} /></div>
      <div style={{ marginBottom: 22 }}><label style={labelStyle}>메모</label><input value={memo} onChange={(e) => setMemo(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} placeholder="예: CMA로 이체" style={inputStyle} /></div>
      {error && <div style={{ color: 'var(--down)', fontSize: 13, marginBottom: 12 }}>{error}</div>}
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}><button onClick={onClose} style={{ padding: '10px 18px', borderRadius: 8, border: '1px solid var(--border)', background: 'transparent', color: 'var(--text)', fontWeight: 600, cursor: 'pointer' }}>취소</button><button disabled={saving} onClick={save} style={{ padding: '10px 22px', borderRadius: 8, border: 0, background: 'var(--accent)', color: '#fff', fontWeight: 700, cursor: saving ? 'wait' : 'pointer' }}>{saving ? '저장 중...' : '이체 저장'}</button></div>
    </div>
  </div>
}
