import { useState, useEffect, useCallback } from 'react'
import AccountFlowModal from './AccountFlowModal'
import AccountExchangeModal from './AccountExchangeModal'

const fmtKRW = (n) => `₩${Math.round(n).toLocaleString('ko-KR')}`
const fmtUSD = (n) => `$${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const fmtPct = (n) => `${n >= 0 ? '+' : ''}${n.toFixed(1)}%`
const fmtProfit = (n) => `${n >= 0 ? '+' : ''}${fmtKRW(n)}`

export default function Accounts() {
  const [accounts, setAccounts] = useState([])
  const [flowModal, setFlowModal] = useState(null)       // { id, name, type }
  const [historyModal, setHistoryModal] = useState(null) // { id, name }
  const [exchangeModal, setExchangeModal] = useState(null) // { id, name }
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0)
  const [addingNew, setAddingNew] = useState(false)
  const [newName, setNewName] = useState('')
  const [addError, setAddError] = useState('')
  const [addSaving, setAddSaving] = useState(false)

  const loadAccounts = useCallback(() => {
    fetch('/api/accounts')
      .then((r) => r.json())
      .then(setAccounts)
      .catch(console.error)
  }, [])

  useEffect(() => { loadAccounts() }, [loadAccounts])

  const handleAddAccount = async () => {
    if (!newName.trim()) { setAddError('증권사 이름을 입력해주세요.'); return }
    setAddSaving(true)
    setAddError('')
    try {
      const res = await fetch('/api/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newName.trim() }),
      })
      if (!res.ok) {
        const err = await res.json()
        setAddError(err.detail || '추가 실패')
        return
      }
      setNewName('')
      setAddingNew(false)
      loadAccounts()
    } catch {
      setAddError('네트워크 오류')
    } finally {
      setAddSaving(false)
    }
  }

  const cancelAdd = () => { setAddingNew(false); setNewName(''); setAddError('') }

  const openExchange = (id, name) => {
    setHistoryModal(null)
    setExchangeModal({ id, name })
  }

  const afterFlowSave = () => {
    setFlowModal(null)
    loadAccounts()
    setHistoryRefreshKey((k) => k + 1)
  }

  const afterExchangeSave = () => {
    setExchangeModal(null)
    loadAccounts()
    setHistoryRefreshKey((k) => k + 1)
  }

  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: '20px 22px' }}>
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(3, 1fr)',
        gap: 16,
        alignContent: 'start',
      }}>
        {accounts.map((acc) => (
          <AccountCard
            key={acc.id}
            acc={acc}
            onClick={() => setHistoryModal({ id: acc.id, name: acc.name })}
            onDeposit={() => setFlowModal({ id: acc.id, name: acc.name, type: 'DEPOSIT' })}
            onWithdraw={() => setFlowModal({ id: acc.id, name: acc.name, type: 'WITHDRAW' })}
            onDelete={() => {
              if (!confirm(`"${acc.name}" 계좌를 삭제하시겠습니까?\n입출금/환전 내역도 함께 삭제됩니다.`)) return
              fetch(`/api/accounts/${acc.id}`, { method: 'DELETE' })
                .then(() => loadAccounts())
                .catch(console.error)
            }}
          />
        ))}

        {/* 계좌 추가 */}
        {addingNew ? (
          <div style={{
            background: 'var(--panel)', border: '1px solid var(--border)',
            borderRadius: 14, padding: 22,
            display: 'flex', flexDirection: 'column', gap: 10,
          }}>
            <div style={{ fontSize: 13, fontWeight: 700 }}>새 계좌 추가</div>
            <input
              autoFocus
              value={newName}
              onChange={(e) => { setNewName(e.target.value); setAddError('') }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleAddAccount()
                if (e.key === 'Escape') cancelAdd()
              }}
              placeholder="증권사 이름 (예: 키움, 미래에셋)"
              style={{
                background: 'var(--bg)', border: '1px solid var(--border)',
                borderRadius: 8, padding: '9px 12px',
                color: 'var(--text)', fontSize: 14, outline: 'none', width: '100%',
              }}
            />
            {addError && <div style={{ fontSize: 12, color: 'var(--down)' }}>{addError}</div>}
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                onClick={handleAddAccount}
                disabled={addSaving}
                style={{
                  flex: 1, background: 'var(--accent)', border: 'none',
                  color: '#fff', borderRadius: 8, padding: '9px 0',
                  fontSize: 13, fontWeight: 700,
                  cursor: addSaving ? 'not-allowed' : 'pointer',
                  opacity: addSaving ? 0.6 : 1,
                }}
              >추가</button>
              <button
                onClick={cancelAdd}
                style={{
                  flex: 1, background: 'transparent', border: '1px solid var(--border)',
                  color: 'var(--muted)', borderRadius: 8, padding: '9px 0',
                  fontSize: 13, fontWeight: 600, cursor: 'pointer',
                }}
              >취소</button>
            </div>
          </div>
        ) : (
          <button
            onClick={() => setAddingNew(true)}
            style={{
              background: 'transparent', border: '2px dashed var(--border)',
              borderRadius: 14, padding: 22, cursor: 'pointer',
              color: 'var(--muted)', fontSize: 13, fontWeight: 600,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              gap: 8, minHeight: 200,
            }}
          >
            <span style={{ fontSize: 24, lineHeight: 1, fontWeight: 300 }}>+</span>
            계좌 추가
          </button>
        )}
      </div>

      {flowModal && (
        <AccountFlowModal
          accountId={flowModal.id}
          accountName={flowModal.name}
          type={flowModal.type}
          onClose={() => setFlowModal(null)}
          onSave={afterFlowSave}
          flowId={flowModal.flowId}
          initialData={flowModal.editData}
          zIndex={flowModal.flowId ? 70 : 60}
        />
      )}

      {historyModal && (
        <FlowHistoryModal
          key={historyModal.id}
          accountId={historyModal.id}
          accountName={historyModal.name}
          refreshKey={historyRefreshKey}
          onClose={() => setHistoryModal(null)}
          onDeposit={() => { setHistoryModal(null); setFlowModal({ id: historyModal.id, name: historyModal.name, type: 'DEPOSIT' }) }}
          onWithdraw={() => { setHistoryModal(null); setFlowModal({ id: historyModal.id, name: historyModal.name, type: 'WITHDRAW' }) }}
          onExchange={() => openExchange(historyModal.id, historyModal.name)}
          onEditFlow={(flowId, data) => setFlowModal({ id: historyModal.id, name: historyModal.name, type: data.type, flowId, editData: data })}
          onEditExchange={(exchId, data) => setExchangeModal({ id: historyModal.id, name: historyModal.name, exchangeId: exchId, editData: data })}
          onDeleteDone={() => loadAccounts()}
        />
      )}

      {exchangeModal && (
        <AccountExchangeModal
          accountId={exchangeModal.id}
          accountName={exchangeModal.name}
          onClose={() => setExchangeModal(null)}
          onSave={afterExchangeSave}
          exchangeId={exchangeModal.exchangeId}
          initialData={exchangeModal.editData}
          accountData={accounts.find((a) => a.id === exchangeModal.id)}
        />
      )}
    </div>
  )
}

function AccountCard({ acc, onClick, onDeposit, onWithdraw, onDelete }) {
  const profit = acc.total_krw - acc.net_deposited_krw
  const profitPct = acc.net_deposited_krw !== 0 ? (profit / acc.net_deposited_krw) * 100 : 0
  const profitColor = profit === 0 ? 'var(--muted)' : profit > 0 ? 'var(--up)' : 'var(--down)'

  // 원화·달러 둘 다 있을 때만 breakdown 표시
  const hasKrw = acc.krw_total !== 0 || acc.krw_net_deposited !== 0
  const hasUsd = acc.usd_total !== 0 || acc.usd_net_deposited !== 0
  const showBreakdown = hasKrw && hasUsd

  const stopAndCall = (fn) => (e) => { e.stopPropagation(); fn() }

  return (
    <div
      onClick={onClick}
      style={{
        background: 'var(--panel)',
        border: '1px solid var(--border)',
        borderRadius: 14,
        padding: 22,
        display: 'flex',
        flexDirection: 'column',
        cursor: 'pointer',
        transition: 'border-color .15s',
      }}
      onMouseEnter={(e) => (e.currentTarget.style.borderColor = 'var(--muted)')}
      onMouseLeave={(e) => (e.currentTarget.style.borderColor = 'var(--border)')}
    >
      {/* 헤더 */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 20 }}>
        <div style={{ fontSize: 17, fontWeight: 700 }}>{acc.name}</div>
        <button
          onClick={stopAndCall(onDelete)}
          title="계좌 삭제"
          style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--muted)', fontSize: 14, padding: '0 2px', lineHeight: 1, opacity: 0.5 }}
        >✕</button>
      </div>

      {/* 수치 */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 20, flex: 1 }}>
        {/* 총 자산 (원화환산) + breakdown */}
        <Row label="총 자산" value={fmtKRW(acc.total_krw)} />
        {showBreakdown && (
          <div style={{ paddingLeft: 10, display: 'flex', flexDirection: 'column', gap: 5, marginTop: -4 }}>
            <SubRow label="원화" value={fmtKRW(acc.krw_total)} />
            <SubRow
              label="달러"
              value={`${fmtUSD(acc.usd_total)}`}
              sub={`≈${fmtKRW(acc.usd_total_krw)}`}
            />
          </div>
        )}

        <Row label="실현 금액" value={fmtKRW(acc.realized_krw)} />
        <Row label="순 입금액" value={fmtKRW(acc.net_deposited_krw)} />
        <div style={{ height: 1, background: 'var(--border)', margin: '2px 0' }} />
        <Row
          label="수익"
          value={`${fmtProfit(profit)} (${fmtPct(profitPct)})`}
          color={profitColor}
        />
      </div>

      {/* 버튼 */}
      <div style={{ display: 'flex', gap: 8 }}>
        <button
          onClick={stopAndCall(onDeposit)}
          style={{ flex: 1, padding: '9px 0', borderRadius: 8, border: 'none', background: 'rgba(0,192,135,0.14)', color: 'var(--up)', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}
        >입금</button>
        <button
          onClick={stopAndCall(onWithdraw)}
          style={{ flex: 1, padding: '9px 0', borderRadius: 8, border: 'none', background: 'rgba(232,64,64,0.14)', color: 'var(--down)', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}
        >출금</button>
      </div>
    </div>
  )
}

function Row({ label, value, color }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
      <span style={{ fontSize: 12, color: 'var(--muted)', flexShrink: 0 }}>{label}</span>
      <span style={{ fontSize: 14, fontWeight: 600, color: color || 'var(--text)', textAlign: 'right' }}>{value}</span>
    </div>
  )
}

function SubRow({ label, value, sub }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
      <span style={{ fontSize: 11, color: 'var(--muted)', flexShrink: 0 }}>└ {label}</span>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 5, textAlign: 'right' }}>
        <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text)' }}>{value}</span>
        {sub && <span style={{ fontSize: 11, color: 'var(--muted)' }}>{sub}</span>}
      </div>
    </div>
  )
}

function FlowHistoryModal({ accountId, accountName, refreshKey, onClose, onDeposit, onWithdraw, onExchange, onEditFlow, onEditExchange, onDeleteDone }) {
  const [flows, setFlows] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setLoading(true)
    fetch(`/api/accounts/${accountId}/flows`)
      .then((r) => r.json())
      .then((data) => { setFlows(data); setLoading(false) })
      .catch(() => setLoading(false))
  }, [accountId, refreshKey])

  const handleDelete = async (flow) => {
    const url = flow.kind === 'exchange'
      ? `/api/accounts/${accountId}/exchanges/${flow.id}`
      : `/api/accounts/${accountId}/flows/${flow.id}`
    try {
      const res = await fetch(url, { method: 'DELETE' })
      if (res.ok) {
        setFlows((prev) => prev.filter((f) => !(f.kind === flow.kind && f.id === flow.id)))
        onDeleteDone()
      }
    } catch (e) {
      console.error(e)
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
          width: 840, maxWidth: '96vw', maxHeight: '80vh',
          background: 'var(--panel2)',
          border: '1px solid var(--border)',
          borderRadius: 16,
          display: 'flex', flexDirection: 'column',
          boxShadow: '0 24px 70px rgba(0,0,0,0.55)',
          overflow: 'hidden',
        }}
      >
        {/* 모달 헤더 */}
        <div style={{ padding: '22px 24px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0, borderBottom: '1px solid var(--border)' }}>
          <div>
            <div style={{ fontSize: 18, fontWeight: 700 }}>{accountName}</div>
            <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 3 }}>입출금·환전 내역</div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={onDeposit} style={{ padding: '7px 12px', borderRadius: 7, border: 'none', background: 'rgba(0,192,135,0.14)', color: 'var(--up)', fontSize: 12, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}>+ 입금</button>
            <button onClick={onWithdraw} style={{ padding: '7px 12px', borderRadius: 7, border: 'none', background: 'rgba(232,64,64,0.14)', color: 'var(--down)', fontSize: 12, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}>− 출금</button>
            <button onClick={onExchange} style={{ padding: '7px 12px', borderRadius: 7, border: '1px solid var(--border)', background: 'transparent', color: 'var(--accent)', fontSize: 12, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}>환전</button>
            <button onClick={onClose} style={{ padding: '7px 10px', borderRadius: 7, border: '1px solid var(--border)', background: 'transparent', color: 'var(--muted)', fontSize: 14, cursor: 'pointer', lineHeight: 1 }}>✕</button>
          </div>
        </div>

        {/* 내역 리스트 */}
        <div style={{ overflowY: 'auto', flex: 1 }}>
          {loading ? (
            <div style={{ padding: 40, textAlign: 'center', color: 'var(--muted)', fontSize: 14 }}>불러오는 중...</div>
          ) : flows.length === 0 ? (
            <div style={{ padding: 40, textAlign: 'center', color: 'var(--muted)', fontSize: 14 }}>입출금·환전 내역이 없습니다.</div>
          ) : (
            flows.map((flow, index) => (
              flow.kind === 'exchange'
                ? <ExchangeRow key={`ex-${flow.id}`} flow={flow} isLatest={index === 0} onEdit={() => onEditExchange(flow.id, flow)} onDelete={() => handleDelete(flow)} />
                : <FlowRow key={`fl-${flow.id}`} flow={flow} isLatest={index === 0} onEdit={() => onEditFlow(flow.id, flow)} onDelete={() => handleDelete(flow)} />
            ))
          )}
        </div>
      </div>
    </div>
  )
}

const actionBtnStyle = (danger = false) => ({
  padding: '2px 8px', borderRadius: 4,
  border: `1px solid ${danger ? 'rgba(232,64,64,0.4)' : 'var(--border)'}`,
  background: 'transparent',
  color: danger ? 'var(--down)' : 'var(--muted)',
  fontSize: 11, cursor: 'pointer', flexShrink: 0, lineHeight: 1.6,
})

function FlowRow({ flow, onEdit, isLatest, onDelete }) {
  const isDeposit = flow.type === 'DEPOSIT'
  const fmtAmt = flow.currency === 'KRW' ? fmtKRW(flow.amount) : fmtUSD(flow.amount)

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '13px 24px', borderBottom: '1px solid var(--border)' }}>
      <div style={{ fontSize: 12, color: 'var(--muted)', flexShrink: 0, width: 86 }}>{flow.date.replace(/-/g, '.')}</div>
      <div style={{
        fontSize: 11, fontWeight: 700, flexShrink: 0, padding: '3px 8px', borderRadius: 5,
        background: isDeposit ? 'rgba(0,192,135,0.14)' : 'rgba(232,64,64,0.14)',
        color: isDeposit ? 'var(--up)' : 'var(--down)',
      }}>{isDeposit ? '입금' : '출금'}</div>
      <div style={{ flex: 1, fontSize: 13, color: flow.memo ? 'var(--text)' : 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {flow.memo || '—'}
      </div>
      <div style={{ fontSize: 14, fontWeight: 700, flexShrink: 0, color: isDeposit ? 'var(--up)' : 'var(--down)' }}>
        {isDeposit ? '+' : '−'}{fmtAmt}
      </div>
      <button style={actionBtnStyle()} onClick={(e) => { e.stopPropagation(); onEdit() }}>수정</button>
      {isLatest && (
        <button style={actionBtnStyle(true)} onClick={(e) => { e.stopPropagation(); onDelete() }}>삭제</button>
      )}
    </div>
  )
}

function ExchangeRow({ flow, onEdit, isLatest, onDelete }) {
  const fromKrw = flow.from_currency === 'KRW'
  const fromFmt = fromKrw ? fmtKRW(flow.from_amount) : fmtUSD(flow.from_amount)
  const toFmt = flow.to_currency === 'KRW' ? fmtKRW(flow.to_amount) : fmtUSD(flow.to_amount)
  const rateFmt = `@₩${Math.round(flow.rate).toLocaleString('ko-KR')}`

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '13px 24px', borderBottom: '1px solid var(--border)' }}>
      <div style={{ fontSize: 12, color: 'var(--muted)', flexShrink: 0, width: 86 }}>{flow.date.replace(/-/g, '.')}</div>
      <div style={{ fontSize: 11, fontWeight: 700, flexShrink: 0, padding: '3px 8px', borderRadius: 5, background: 'rgba(74,158,255,0.14)', color: 'var(--accent)' }}>환전</div>
      <div style={{ flex: 1, fontSize: 13, color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {flow.memo || `${flow.from_currency} → ${flow.to_currency}`}
      </div>
      <div style={{ textAlign: 'right', flexShrink: 0 }}>
        <div style={{ fontSize: 13, fontWeight: 600 }}>{fromFmt} → {toFmt}</div>
        <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>{rateFmt}</div>
      </div>
      <button style={actionBtnStyle()} onClick={(e) => { e.stopPropagation(); onEdit() }}>수정</button>
      {isLatest && (
        <button style={actionBtnStyle(true)} onClick={(e) => { e.stopPropagation(); onDelete() }}>삭제</button>
      )}
    </div>
  )
}
