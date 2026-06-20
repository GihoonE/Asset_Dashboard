import { useState, useEffect } from 'react'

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

export default function EntryModal({ mode, date, entry, categories, onClose, onSave }) {
  const isEdit = mode === 'edit'
  const [form, setForm] = useState({
    type:          entry?.type ?? 'EXPENSE',
    amount:        entry?.amount?.toString() ?? '',
    category:      entry?.category    ?? '',
    description:   entry?.description ?? '',
    date:          date ?? new Date().toISOString().slice(0, 10),
    accountId:     null,  // EXPENSE: 출금 계좌, INCOME: 입금 계좌
    fromAccountId: null,  // TRANSFER: 보내는 계좌
    toAccountId:   null,  // TRANSFER: 받는 계좌
  })
  const [accounts, setAccounts] = useState([])
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    fetch('/api/budget/accounts')
      .then((r) => r.json())
      .then(setAccounts)
      .catch(console.error)
  }, [])

  const set = (patch) => setForm((f) => ({ ...f, ...patch }))

  const handleSave = async () => {
    const amount = parseFloat(form.amount)
    if (!amount || amount <= 0) { setError('금액을 입력해주세요.'); return }
    if (!form.date) { setError('날짜를 선택해주세요.'); return }

    // ── 이체: asset_transfers 에 기록 ──
    if (form.type === 'TRANSFER') {
      if (!form.fromAccountId) { setError('보내는 계좌를 선택해주세요.'); return }
      if (!form.toAccountId)   { setError('받는 계좌를 선택해주세요.'); return }
      setSaving(true); setError('')
      try {
        const res = await fetch('/api/asset-transfers', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            from_kind: 'BUDGET', from_account_id: form.fromAccountId,
            to_kind:   'BUDGET', to_account_id:   form.toAccountId,
            amount, date: form.date, memo: form.description || '이체',
          }),
        })
        if (!res.ok) { const e = await res.json(); setError(e.detail || '이체 실패'); return }
        onSave()
      } catch { setError('네트워크 오류') } finally { setSaving(false) }
      return
    }

    // ── 지출 / 수입 ──
    setSaving(true); setError('')
    try {
      const url = isEdit ? `/api/budget/entries/${entry.id}` : '/api/budget/entries'
      const res = await fetch(url, {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: form.type, amount, category: form.category, description: form.description, date: form.date }),
      })
      if (!res.ok) { const e = await res.json(); setError(e.detail || '저장 실패'); return }

      // 계좌 연동 — 추가 모드에서만
      if (form.accountId && !isEdit) {
        const flowType = form.type === 'INCOME' ? 'DEPOSIT' : 'WITHDRAW'
        const fr = await fetch(`/api/budget/accounts/${form.accountId}/flows`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ type: flowType, amount, date: form.date, memo: form.category || form.type }),
        })
        if (!fr.ok) {
          const e = await fr.json()
          setError(`내역은 저장됐으나 계좌 반영 실패: ${e.detail || '오류'}`)
          return
        }
      }
      onSave()
    } catch { setError('네트워크 오류') } finally { setSaving(false) }
  }

  const isTransfer = form.type === 'TRANSFER'
  const isIncome   = form.type === 'INCOME'

  // 타입별 토글 버튼 색상
  const typeColor = { EXPENSE: 'var(--down)', INCOME: 'var(--up)', TRANSFER: 'var(--accent)' }
  const typeTextColor = { EXPENSE: '#fff', INCOME: '#062e22', TRANSFER: '#fff' }

  return (
    <div
      onClick={onClose}
      style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.62)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 60 }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ width: 420, maxWidth: '92vw', background: 'var(--panel2)', border: '1px solid var(--border)', borderRadius: 16, padding: 26, boxShadow: '0 24px 70px rgba(0,0,0,0.55)' }}
      >
        <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 22 }}>
          {isEdit ? '내역 수정' : '내역 추가'}
        </div>

        {/* 종류 토글 */}
        <div style={{ marginBottom: 16 }}>
          <label style={labelStyle}>종류</label>
          <div style={{ display: 'flex', background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 8, padding: 3, gap: 3 }}>
            {[
              { key: 'EXPENSE',  label: '지출' },
              { key: 'INCOME',   label: '수입' },
              ...(!isEdit ? [{ key: 'TRANSFER', label: '이체' }] : []),
            ].map(({ key, label }) => {
              const active = form.type === key
              return (
                <button key={key}
                  onClick={() => set({ type: key, accountId: null, fromAccountId: null, toAccountId: null })}
                  style={{
                    flex: 1, padding: '8px 0', borderRadius: 6, border: 'none', cursor: 'pointer',
                    fontSize: 13, fontWeight: 700,
                    background: active ? typeColor[key] : 'transparent',
                    color: active ? typeTextColor[key] : 'var(--muted)',
                    transition: 'background .15s, color .15s',
                  }}
                >{label}</button>
              )
            })}
          </div>
        </div>

        {/* 금액 */}
        <div style={{ marginBottom: 16 }}>
          <label style={labelStyle}>금액</label>
          <div style={{ display: 'flex', alignItems: 'center', background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 8, padding: '0 12px' }}>
            <span style={{ color: 'var(--muted)', fontSize: 14, marginRight: 8 }}>₩</span>
            <input autoFocus type="text" inputMode="numeric"
              value={form.amount ? Number(form.amount).toLocaleString('ko-KR') : ''}
              onChange={(e) => set({ amount: e.target.value.replace(/[^\d]/g, '') })}
              placeholder="0"
              style={{ flex: 1, background: 'transparent', border: 'none', padding: '10px 0', color: 'var(--text)', fontSize: 14, outline: 'none' }}
            />
          </div>
        </div>

        {/* 날짜 */}
        <div style={{ marginBottom: 16 }}>
          <label style={labelStyle}>날짜</label>
          <input type="date" value={form.date} onChange={(e) => set({ date: e.target.value })} style={inputStyle} />
        </div>

        {isTransfer ? (
          /* ── 이체: 보내는 계좌 / 받는 계좌 ── */
          <>
            <AccountSelector
              label="보내는 계좌"
              accounts={accounts}
              selected={form.fromAccountId}
              disabled={form.toAccountId}
              onSelect={(id) => set({ fromAccountId: id })}
            />
            <AccountSelector
              label="받는 계좌"
              accounts={accounts}
              selected={form.toAccountId}
              disabled={form.fromAccountId}
              onSelect={(id) => set({ toAccountId: id })}
            />
            <div style={{ marginBottom: 16 }}>
              <label style={labelStyle}>메모</label>
              <input type="text" value={form.description}
                onChange={(e) => set({ description: e.target.value })}
                onKeyDown={(e) => e.key === 'Enter' && handleSave()}
                placeholder="이체 메모 (선택)"
                style={inputStyle}
              />
            </div>
          </>
        ) : (
          /* ── 지출 / 수입 ── */
          <>
            <div style={{ marginBottom: 16 }}>
              <label style={labelStyle}>카테고리</label>
              <input type="text" list="entry-category-list" value={form.category}
                onChange={(e) => set({ category: e.target.value })}
                placeholder={isIncome ? '급여, 이자, 부수입...' : '식비, 교통, 쇼핑...'}
                style={inputStyle}
              />
              <datalist id="entry-category-list">
                {categories.map((c) => <option key={c} value={c} />)}
              </datalist>
            </div>

            <div style={{ marginBottom: 16 }}>
              <label style={labelStyle}>메모</label>
              <input type="text" value={form.description}
                onChange={(e) => set({ description: e.target.value })}
                onKeyDown={(e) => e.key === 'Enter' && handleSave()}
                placeholder="선택 사항"
                style={inputStyle}
              />
            </div>

            {/* 계좌 연동 — 추가 모드에서만 */}
            {!isEdit && accounts.length > 0 && (
              <div style={{ marginBottom: 16 }}>
                <label style={labelStyle}>
                  계좌 연동 <span style={{ fontWeight: 400 }}>(선택)</span>
                </label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  <AccountChip label="연동 안 함" active={form.accountId === null} color="neutral"
                    onClick={() => set({ accountId: null })} />
                  {accounts.map((acc) => (
                    <AccountChip key={acc.id} label={acc.name}
                      active={form.accountId === acc.id}
                      color={isIncome ? 'up' : 'down'}
                      onClick={() => set({ accountId: acc.id })}
                    />
                  ))}
                </div>
                {form.accountId && (
                  <div style={{ marginTop: 7, fontSize: 11, color: isIncome ? 'var(--up)' : 'var(--down)', fontWeight: 600 }}>
                    {isIncome ? '↑ 선택한 계좌에 자동 입금됩니다' : '↓ 선택한 계좌에서 자동 출금됩니다'}
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {error && <div style={{ fontSize: 13, color: 'var(--down)', marginBottom: 12 }}>{error}</div>}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <button onClick={onClose}
            style={{ background: 'transparent', border: '1px solid var(--border)', color: 'var(--text)', borderRadius: 8, padding: '10px 18px', fontSize: 14, fontWeight: 600, cursor: 'pointer' }}
          >취소</button>
          <button onClick={handleSave} disabled={saving}
            style={{ background: isTransfer ? 'var(--accent)' : 'var(--accent)', border: 'none', color: '#fff', borderRadius: 8, padding: '10px 22px', fontSize: 14, fontWeight: 700, cursor: saving ? 'not-allowed' : 'pointer', opacity: saving ? 0.6 : 1 }}
          >{saving ? '처리 중...' : isEdit ? '수정 저장' : isTransfer ? '이체' : '추가'}</button>
        </div>
      </div>
    </div>
  )
}

// ── 서브 컴포넌트 ─────────────────────────────────────────────────

function AccountSelector({ label, accounts, selected, disabled, onSelect }) {
  return (
    <div style={{ marginBottom: 16 }}>
      <label style={labelStyle}>{label}</label>
      <div style={{ position: 'relative' }}>
        <select
          value={selected ?? ''}
          onChange={(e) => onSelect(e.target.value ? Number(e.target.value) : null)}
          style={{
            ...inputStyle,
            cursor: 'pointer',
            appearance: 'none',
            paddingRight: 36,
            colorScheme: 'dark',
            color: selected ? 'var(--text)' : 'var(--muted)',
          }}
        >
          <option value="">계좌 선택</option>
          {accounts.map((acc) => (
            <option key={acc.id} value={acc.id} disabled={acc.id === disabled}>
              {acc.name}{acc.id === disabled ? ' (선택 불가)' : ''}
            </option>
          ))}
        </select>
        <span style={{
          position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)',
          pointerEvents: 'none', color: 'var(--muted)', fontSize: 12,
        }}>▾</span>
      </div>
    </div>
  )
}

function AccountChip({ label, active, color, onClick }) {
  const colors = {
    up:      { border: 'var(--up)',     bg: 'rgba(0,192,135,0.12)',  text: 'var(--up)' },
    down:    { border: 'var(--down)',   bg: 'rgba(232,64,64,0.12)',  text: 'var(--down)' },
    neutral: { border: 'var(--accent)', bg: 'rgba(74,158,255,0.1)', text: 'var(--accent)' },
  }
  const c = colors[color]
  return (
    <button onClick={onClick}
      style={{
        padding: '5px 11px', borderRadius: 7, fontSize: 12, cursor: 'pointer',
        border: `1px solid ${active ? c.border : 'var(--border)'}`,
        background: active ? c.bg : 'transparent',
        color: active ? c.text : 'var(--muted)',
        fontWeight: active ? 700 : 400,
        transition: 'all .12s',
      }}
    >{label}</button>
  )
}
