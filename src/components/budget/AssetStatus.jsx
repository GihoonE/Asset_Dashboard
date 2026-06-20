import { useState, useEffect, useCallback, useLayoutEffect, useRef } from 'react'
import AccountFlowModal from '../AccountFlowModal'
import BudgetFlowModal from './BudgetFlowModal'
import AssetTransferModal from './AssetTransferModal'

const fmtKRW = (n) => `₩${Math.round(n).toLocaleString('ko-KR')}`

export default function AssetStatus() {
  const [investAccounts, setInvestAccounts] = useState([])
  const [budgetAccounts, setBudgetAccounts] = useState([])
  const [investFlowModal, setInvestFlowModal] = useState(null)  // { id, name, type }
  const [budgetFlowModal, setBudgetFlowModal] = useState(null)  // { id, name, type, flowId?, initialData? }
  const [historyModal, setHistoryModal] = useState(null)        // { id, name }
  const [addingType, setAddingType] = useState(null)            // 'INVEST' | 'CASH' | 'SAVINGS'
  const [newName, setNewName] = useState('')
  const [maturityDate, setMaturityDate] = useState('')
  const [addError, setAddError] = useState('')
  const [addSaving, setAddSaving] = useState(false)
  const [transferSource, setTransferSource] = useState(null)
  const [dragging, setDragging] = useState(null)
  const [dropTarget, setDropTarget] = useState(null)
  const cardRefs = useRef(new Map())
  const previousPositions = useRef(new Map())
  const previewOrders = useRef(new Map())

  const loadInvest = useCallback(() => {
    fetch('/api/accounts').then((r) => r.json()).then(setInvestAccounts).catch(console.error)
  }, [])

  const loadBudget = useCallback(() => {
    fetch('/api/budget/accounts').then((r) => r.json()).then(setBudgetAccounts).catch(console.error)
  }, [])

  useEffect(() => { loadInvest(); loadBudget() }, [loadInvest, loadBudget])

  const cashAccounts = budgetAccounts.filter((a) => a.type === 'CASH')
  const savingsAccounts = budgetAccounts.filter((a) => a.type === 'SAVINGS')

  const investTotal = investAccounts.reduce((s, a) => s + (a.total_krw ?? 0), 0)
  const cashTotal = cashAccounts.reduce((s, a) => s + a.balance, 0)
  const savingsTotal = savingsAccounts.reduce((s, a) => s + a.balance, 0)

  const startAdd = (type) => { setAddingType(type); setNewName(''); setMaturityDate(''); setAddError('') }
  const cancelAdd = () => { setAddingType(null); setNewName(''); setMaturityDate(''); setAddError('') }

  const handleAddAccount = async () => {
    if (!newName.trim()) { setAddError('이름을 입력해주세요.'); return }
    if (addingType === 'SAVINGS' && !maturityDate) { setAddError('만기일을 입력해주세요.'); return }
    setAddSaving(true); setAddError('')
    try {
      const isInvest = addingType === 'INVEST'
      const res = await fetch(isInvest ? '/api/accounts' : '/api/budget/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(isInvest
          ? { name: newName.trim() }
          : { name: newName.trim(), type: addingType, maturity_date: addingType === 'SAVINGS' ? maturityDate : null }),
      })
      if (!res.ok) { const e = await res.json(); setAddError(e.detail || '추가 실패'); return }
      cancelAdd()
      isInvest ? loadInvest() : loadBudget()
    } catch { setAddError('네트워크 오류') } finally { setAddSaving(false) }
  }

  const deleteBudgetAccount = async (id, name) => {
    if (!confirm(`"${name}" 계좌를 삭제하시겠습니까?\n입출금 내역도 함께 삭제됩니다.`)) return
    await fetch(`/api/budget/accounts/${id}`, { method: 'DELETE' })
    loadBudget()
  }

  const renameAsset = async (kind, account) => {
    const name = prompt('자산 이름', account.name)?.trim()
    if (!name || name === account.name) return
    const base = kind === 'INVEST' ? '/api/accounts' : '/api/budget/accounts'
    const res = await fetch(`${base}/${account.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) })
    if (!res.ok) { const body = await res.json().catch(() => ({})); alert(body.detail || '이름 변경에 실패했습니다.'); return }
    kind === 'INVEST' ? loadInvest() : loadBudget()
  }

  const reorder = async (kind, type, targetId, position = 'before') => {
    if (!dragging || dragging.kind !== kind || dragging.type !== type || dragging.id === targetId) return
    const items = kind === 'INVEST' ? investAccounts : budgetAccounts.filter((a) => a.type === type)
    const draggedItem = items.find((a) => a.id === dragging.id)
    const remaining = items.filter((a) => a.id !== dragging.id)
    const targetIndex = remaining.findIndex((a) => a.id === targetId)
    const next = [...remaining]
    next.splice(targetIndex + (position === 'after' ? 1 : 0), 0, draggedItem)
    if (kind === 'INVEST') setInvestAccounts(next)
    else setBudgetAccounts((all) => [...all.filter((a) => a.type !== type), ...next])
    setDragging(null)
    await fetch(kind === 'INVEST' ? '/api/account-orders' : '/api/budget-account-orders', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: next.map((a) => a.id) }) })
    kind === 'INVEST' ? loadInvest() : loadBudget()
  }

  // 카드가 새 위치로 갈 때 이전 좌표에서 출발하게 해 자연스럽게 자리를 교환한다.
  useLayoutEffect(() => {
    const nextPositions = new Map()
    cardRefs.current.forEach((node, key) => {
      const rect = node.getBoundingClientRect()
      nextPositions.set(key, rect)
      const previous = previousPositions.current.get(key)
      if (!previous) return
      const dx = previous.left - rect.left
      const dy = previous.top - rect.top
      if (!dx && !dy) return
      node.style.transition = 'none'
      node.style.transform = `translate(${dx}px, ${dy}px)`
      requestAnimationFrame(() => { node.style.transition = 'transform 180ms cubic-bezier(.2,.8,.2,1)'; node.style.transform = '' })
    })
    previousPositions.current = nextPositions
  }, [investAccounts, budgetAccounts])

  const dragCardProps = (kind, type, id) => ({
    draggable: true,
    onDragStart: (e) => { e.dataTransfer.effectAllowed = 'move'; setDragging({ kind, type, id }) },
    onDragOver: (e) => {
      e.preventDefault()
      const rect = e.currentTarget.getBoundingClientRect()
      setDropTarget({ kind, type, id, position: e.clientY < rect.top + rect.height / 2 ? 'before' : 'after' })
    },
    onDrop: () => reorder(kind, type, id, dropTarget?.position),
    onDragEnd: () => { setDragging(null); setDropTarget(null) },
  })

  return (
    <div style={{ flex: 1, display: 'flex', minHeight: 0, overflow: 'hidden' }}>

      {/* ── 투자자산 ── */}
      <AssetColumn title="투자자산" total={fmtKRW(investTotal)} accent>
        {investAccounts.length === 0 ? (
          <div style={{ fontSize: 13, color: 'var(--muted)', textAlign: 'center', paddingTop: 40, lineHeight: 1.8 }}>
            증권 계좌가 없습니다<br />
            <span style={{ fontSize: 12 }}>투자 › 자산목록에서 추가하세요</span>
          </div>
        ) : investAccounts.map((acc) => (
          <div key={acc.id} ref={(node) => node ? cardRefs.current.set(`INVEST:INVEST:${acc.id}`, node) : cardRefs.current.delete(`INVEST:INVEST:${acc.id}`)} {...dragCardProps('INVEST', 'INVEST', acc.id)} style={{ cursor: 'grab', opacity: dragging?.id === acc.id ? .42 : 1, borderTop: dropTarget?.kind === 'INVEST' && dropTarget?.type === 'INVEST' && dropTarget?.id === acc.id && dropTarget?.position === 'before' ? '2px dashed var(--accent)' : '2px solid transparent', borderBottom: dropTarget?.kind === 'INVEST' && dropTarget?.type === 'INVEST' && dropTarget?.id === acc.id && dropTarget?.position === 'after' ? '2px dashed var(--accent)' : '2px solid transparent', paddingTop: dropTarget?.kind === 'INVEST' && dropTarget?.type === 'INVEST' && dropTarget?.id === acc.id && dropTarget?.position === 'before' ? 8 : 0, paddingBottom: dropTarget?.kind === 'INVEST' && dropTarget?.type === 'INVEST' && dropTarget?.id === acc.id && dropTarget?.position === 'after' ? 8 : 0 }}><InvestCard
            acc={acc}
            onDeposit={() => setInvestFlowModal({ id: acc.id, name: acc.name, type: 'DEPOSIT' })}
            onWithdraw={() => setInvestFlowModal({ id: acc.id, name: acc.name, type: 'WITHDRAW' })}
            onTransfer={() => setTransferSource({ id: acc.id, name: acc.name, kind: 'INVEST', group: '투자자산' })}
            onRename={() => renameAsset('INVEST', acc)}
          /></div>
        ))}
        {addingType === 'INVEST' ? (
          <AddForm
            value={newName}
            onChange={(v) => { setNewName(v); setAddError('') }}
            onSave={handleAddAccount}
            onCancel={cancelAdd}
            saving={addSaving}
            error={addError}
            placeholder="예: 미래에셋, 키움증권"
          />
        ) : (
          <AddButton onClick={() => startAdd('INVEST')} label="증권 계좌 추가" />
        )}
      </AssetColumn>

      <Divider />

      {/* ── 현금 ── */}
      <AssetColumn title="현금" total={fmtKRW(cashTotal)}>
        {cashAccounts.map((acc) => (
          <div key={acc.id} ref={(node) => node ? cardRefs.current.set(`BUDGET:CASH:${acc.id}`, node) : cardRefs.current.delete(`BUDGET:CASH:${acc.id}`)} {...dragCardProps('BUDGET', 'CASH', acc.id)} style={{ cursor: 'grab', opacity: dragging?.id === acc.id ? .42 : 1, borderTop: dropTarget?.kind === 'BUDGET' && dropTarget?.type === 'CASH' && dropTarget?.id === acc.id && dropTarget?.position === 'before' ? '2px dashed var(--accent)' : '2px solid transparent', borderBottom: dropTarget?.kind === 'BUDGET' && dropTarget?.type === 'CASH' && dropTarget?.id === acc.id && dropTarget?.position === 'after' ? '2px dashed var(--accent)' : '2px solid transparent', paddingTop: dropTarget?.kind === 'BUDGET' && dropTarget?.type === 'CASH' && dropTarget?.id === acc.id && dropTarget?.position === 'before' ? 8 : 0, paddingBottom: dropTarget?.kind === 'BUDGET' && dropTarget?.type === 'CASH' && dropTarget?.id === acc.id && dropTarget?.position === 'after' ? 8 : 0 }}><BudgetCard
            acc={acc}
            onDeposit={() => setBudgetFlowModal({ id: acc.id, name: acc.name, type: 'DEPOSIT' })}
            onWithdraw={() => setBudgetFlowModal({ id: acc.id, name: acc.name, type: 'WITHDRAW' })}
            onHistory={() => setHistoryModal({ id: acc.id, name: acc.name })}
            onDelete={() => deleteBudgetAccount(acc.id, acc.name)}
            onTransfer={() => setTransferSource({ id: acc.id, name: acc.name, kind: 'BUDGET', group: '현금' })}
            onRename={() => renameAsset('BUDGET', acc)}
          /></div>
        ))}
        {addingType === 'CASH' ? (
          <AddForm
            value={newName}
            onChange={(v) => { setNewName(v); setAddError('') }}
            onSave={handleAddAccount}
            onCancel={cancelAdd}
            saving={addSaving}
            error={addError}
            placeholder="예: 지갑, 비상금"
          />
        ) : (
          <AddButton onClick={() => startAdd('CASH')} label="현금 추가" />
        )}
      </AssetColumn>

      <Divider />

      {/* ── 예적금 ── */}
      <AssetColumn title="예적금" total={fmtKRW(savingsTotal)}>
        {savingsAccounts.map((acc) => (
          <div key={acc.id} ref={(node) => node ? cardRefs.current.set(`BUDGET:SAVINGS:${acc.id}`, node) : cardRefs.current.delete(`BUDGET:SAVINGS:${acc.id}`)} {...dragCardProps('BUDGET', 'SAVINGS', acc.id)} style={{ cursor: 'grab', opacity: dragging?.id === acc.id ? .42 : 1, borderTop: dropTarget?.kind === 'BUDGET' && dropTarget?.type === 'SAVINGS' && dropTarget?.id === acc.id && dropTarget?.position === 'before' ? '2px dashed var(--accent)' : '2px solid transparent', borderBottom: dropTarget?.kind === 'BUDGET' && dropTarget?.type === 'SAVINGS' && dropTarget?.id === acc.id && dropTarget?.position === 'after' ? '2px dashed var(--accent)' : '2px solid transparent', paddingTop: dropTarget?.kind === 'BUDGET' && dropTarget?.type === 'SAVINGS' && dropTarget?.id === acc.id && dropTarget?.position === 'before' ? 8 : 0, paddingBottom: dropTarget?.kind === 'BUDGET' && dropTarget?.type === 'SAVINGS' && dropTarget?.id === acc.id && dropTarget?.position === 'after' ? 8 : 0 }}><BudgetCard
            acc={acc}
            onDeposit={() => setBudgetFlowModal({ id: acc.id, name: acc.name, type: 'DEPOSIT' })}
            onWithdraw={() => setBudgetFlowModal({ id: acc.id, name: acc.name, type: 'WITHDRAW' })}
            onHistory={() => setHistoryModal({ id: acc.id, name: acc.name })}
            onDelete={() => deleteBudgetAccount(acc.id, acc.name)}
            onTransfer={() => setTransferSource({ id: acc.id, name: acc.name, kind: 'BUDGET', group: '예적금' })}
            onRename={() => renameAsset('BUDGET', acc)}
          /></div>
        ))}
        {addingType === 'SAVINGS' ? (
          <AddForm
            value={newName}
            onChange={(v) => { setNewName(v); setAddError('') }}
            onSave={handleAddAccount}
            onCancel={cancelAdd}
            saving={addSaving}
            error={addError}
            placeholder="예: 국민은행 예금, 카카오 적금"
            maturityDate={maturityDate}
            onMaturityDateChange={(value) => { setMaturityDate(value); setAddError('') }}
          />
        ) : (
          <AddButton onClick={() => startAdd('SAVINGS')} label="예적금 추가" />
        )}
      </AssetColumn>

      {/* ── 모달 ── */}
      {investFlowModal && (
        <AccountFlowModal
          accountId={investFlowModal.id}
          accountName={investFlowModal.name}
          type={investFlowModal.type}
          onClose={() => setInvestFlowModal(null)}
          onSave={() => { setInvestFlowModal(null); loadInvest() }}
        />
      )}

      {budgetFlowModal && (
        <BudgetFlowModal
          accountId={budgetFlowModal.id}
          accountName={budgetFlowModal.name}
          type={budgetFlowModal.type}
          flowId={budgetFlowModal.flowId}
          initialData={budgetFlowModal.initialData}
          onClose={() => setBudgetFlowModal(null)}
          onSave={() => { setBudgetFlowModal(null); loadBudget() }}
        />
      )}

      {historyModal && (
        <BudgetHistoryModal
          accountId={historyModal.id}
          accountName={historyModal.name}
          onClose={() => setHistoryModal(null)}
          onDeposit={() => {
            const { id, name } = historyModal
            setHistoryModal(null)
            setBudgetFlowModal({ id, name, type: 'DEPOSIT' })
          }}
          onWithdraw={() => {
            const { id, name } = historyModal
            setHistoryModal(null)
            setBudgetFlowModal({ id, name, type: 'WITHDRAW' })
          }}
          onEdit={(flowId, data) => {
            const { id, name } = historyModal
            setHistoryModal(null)
            setBudgetFlowModal({ id, name, type: data.type, flowId, initialData: data })
          }}
          onDeleteDone={loadBudget}
        />
      )}
      {transferSource && <AssetTransferModal source={transferSource} cashAccounts={cashAccounts} savingsAccounts={savingsAccounts} investAccounts={investAccounts} onClose={() => setTransferSource(null)} onSave={() => { setTransferSource(null); loadInvest(); loadBudget() }} />}
    </div>
  )
}

// ── 서브 컴포넌트 ────────────────────────────────────────────────────

function AssetColumn({ title, total, accent, children }) {
  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      <div style={{ padding: '20px 24px 18px', borderBottom: '1px solid var(--border)', flexShrink: 0 }}>
        <div style={{
          fontSize: 11, fontWeight: 700, letterSpacing: '0.08em',
          color: accent ? 'var(--accent)' : 'var(--muted)',
          marginBottom: 8, textTransform: 'uppercase',
        }}>
          {title}
        </div>
        <div style={{ fontSize: 22, fontWeight: 700 }}>{total}</div>
      </div>
      <div style={{ flex: 1, overflowY: 'auto', padding: '16px 24px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {children}
      </div>
    </div>
  )
}

function Divider() {
  return <div style={{ width: 1, background: 'var(--border)', flexShrink: 0 }} />
}

function InvestCard({ acc, onDeposit, onWithdraw, onTransfer, onRename }) {
  const stop = (fn) => (e) => { e.stopPropagation(); fn() }
  return (
    <div style={{ background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 12, padding: '16px 18px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}><div style={{ fontWeight: 700, fontSize: 15 }}>{acc.name}</div><button onClick={stop(onRename)} title="이름 수정" style={{ border: 0, background: 'transparent', color: 'var(--muted)', cursor: 'pointer' }}>✎</button></div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 14 }}>
        <span style={{ fontSize: 12, color: 'var(--muted)' }}>총 자산</span>
        <span style={{ fontSize: 15, fontWeight: 700 }}>{fmtKRW(acc.total_krw ?? 0)}</span>
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <ActionBtn onClick={stop(onDeposit)} color="up">입금</ActionBtn>
        <ActionBtn onClick={stop(onWithdraw)} color="down">출금</ActionBtn>
        <ActionBtn onClick={stop(onTransfer)} color="transfer">이체</ActionBtn>
      </div>
    </div>
  )
}

function BudgetCard({ acc, onDeposit, onWithdraw, onTransfer, onHistory, onDelete, onRename }) {
  const stop = (fn) => (e) => { e.stopPropagation(); fn() }
  return (
    <div
      onClick={onHistory}
      style={{ background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 12, padding: '16px 18px', cursor: 'pointer', transition: 'border-color .15s' }}
      onMouseEnter={(e) => (e.currentTarget.style.borderColor = 'var(--muted)')}
      onMouseLeave={(e) => (e.currentTarget.style.borderColor = 'var(--border)')}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
        <div style={{ fontWeight: 700, fontSize: 15 }}>{acc.name}</div>
        <div style={{ display: 'flex', gap: 8 }}><button onClick={stop(onRename)} title="이름 수정" style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--muted)', fontSize: 15, padding: '0 2px' }}>✎</button><button onClick={stop(onDelete)} style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--muted)', fontSize: 14, padding: '0 2px', opacity: 0.5, lineHeight: 1 }}>✕</button></div>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 14 }}>
        <span style={{ fontSize: 12, color: 'var(--muted)' }}>잔액</span>
        <span style={{ fontSize: 15, fontWeight: 700 }}>{fmtKRW(acc.balance)}</span>
      </div>
      {acc.type === 'SAVINGS' && acc.maturity_date && (
        <div style={{ marginTop: -7, marginBottom: 14, color: 'var(--muted)', fontSize: 12 }}>
          만기일&nbsp; {acc.maturity_date.replace(/-/g, '.')}
        </div>
      )}
      <div style={{ display: 'flex', gap: 8 }}>
        <ActionBtn onClick={stop(onDeposit)} color="up">입금</ActionBtn>
        <ActionBtn onClick={stop(onWithdraw)} color="down">출금</ActionBtn>
        <ActionBtn onClick={stop(onTransfer)} color="transfer">이체</ActionBtn>
      </div>
    </div>
  )
}

function ActionBtn({ children, onClick, color }) {
  const isUp = color === 'up'
  const isTransfer = color === 'transfer'
  return (
    <button
      onClick={onClick}
      style={{
        flex: 1, padding: '8px 0', borderRadius: 7, border: 'none',
        background: isTransfer ? 'rgba(74,158,255,0.14)' : isUp ? 'rgba(0,192,135,0.14)' : 'rgba(232,64,64,0.14)',
        color: isTransfer ? 'var(--accent)' : isUp ? 'var(--up)' : 'var(--down)',
        fontSize: 12, fontWeight: 700, cursor: 'pointer',
      }}
    >{children}</button>
  )
}

function AddButton({ onClick, label }) {
  return (
    <button
      onClick={onClick}
      style={{
        background: 'transparent', border: '2px dashed var(--border)', borderRadius: 12,
        padding: '18px 0', cursor: 'pointer', color: 'var(--muted)',
        fontSize: 13, fontWeight: 600, width: '100%',
        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
      }}
    >
      <span style={{ fontSize: 18, fontWeight: 300 }}>+</span>
      {label}
    </button>
  )
}

function AddForm({ value, onChange, onSave, onCancel, saving, error, placeholder, maturityDate, onMaturityDateChange }) {
  return (
    <div style={{ background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 12, padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 10 }}>
      <input
        autoFocus
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') onSave(); if (e.key === 'Escape') onCancel() }}
        placeholder={placeholder}
        style={{ background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 8, padding: '9px 12px', color: 'var(--text)', fontSize: 14, outline: 'none', width: '100%' }}
      />
      {onMaturityDateChange && (
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6, color: 'var(--muted)', fontSize: 12 }}>
          만기일
          <input
            type="date"
            value={maturityDate}
            onChange={(e) => onMaturityDateChange(e.target.value)}
            style={{ background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 8, padding: '9px 12px', color: 'var(--text)', fontSize: 14, outline: 'none', width: '100%', colorScheme: 'dark' }}
          />
        </label>
      )}
      {error && <div style={{ fontSize: 12, color: 'var(--down)' }}>{error}</div>}
      <div style={{ display: 'flex', gap: 8 }}>
        <button onClick={onSave} disabled={saving} style={{ flex: 1, background: 'var(--accent)', border: 'none', color: '#fff', borderRadius: 8, padding: '9px 0', fontSize: 13, fontWeight: 700, cursor: saving ? 'not-allowed' : 'pointer', opacity: saving ? 0.6 : 1 }}>추가</button>
        <button onClick={onCancel} style={{ flex: 1, background: 'transparent', border: '1px solid var(--border)', color: 'var(--muted)', borderRadius: 8, padding: '9px 0', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>취소</button>
      </div>
    </div>
  )
}

function BudgetHistoryModal({ accountId, accountName, onClose, onDeposit, onWithdraw, onEdit, onDeleteDone }) {
  const [flows, setFlows] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setLoading(true)
    fetch(`/api/budget/accounts/${accountId}/flows`)
      .then((r) => r.json())
      .then((data) => { setFlows(data); setLoading(false) })
      .catch(() => setLoading(false))
  }, [accountId])

  const handleDelete = async (id) => {
    await fetch(`/api/budget/accounts/${accountId}/flows/${id}`, { method: 'DELETE' })
    setFlows((prev) => prev.filter((f) => f.id !== id))
    onDeleteDone()
  }

  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.62)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 60 }}>
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 580, maxWidth: '92vw', maxHeight: '75vh',
          background: 'var(--panel2)', border: '1px solid var(--border)',
          borderRadius: 16, display: 'flex', flexDirection: 'column',
          boxShadow: '0 24px 70px rgba(0,0,0,0.55)', overflow: 'hidden',
        }}
      >
        <div style={{ padding: '20px 24px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0, borderBottom: '1px solid var(--border)' }}>
          <div>
            <div style={{ fontSize: 17, fontWeight: 700 }}>{accountName}</div>
            <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>입출금 내역</div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={onDeposit} style={{ padding: '7px 12px', borderRadius: 7, border: 'none', background: 'rgba(0,192,135,0.14)', color: 'var(--up)', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>+ 입금</button>
            <button onClick={onWithdraw} style={{ padding: '7px 12px', borderRadius: 7, border: 'none', background: 'rgba(232,64,64,0.14)', color: 'var(--down)', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>− 출금</button>
            <button onClick={onClose} style={{ padding: '7px 10px', borderRadius: 7, border: '1px solid var(--border)', background: 'transparent', color: 'var(--muted)', fontSize: 14, cursor: 'pointer', lineHeight: 1 }}>✕</button>
          </div>
        </div>

        <div style={{ overflowY: 'auto', flex: 1 }}>
          {loading ? (
            <div style={{ padding: 40, textAlign: 'center', color: 'var(--muted)', fontSize: 14 }}>불러오는 중...</div>
          ) : flows.length === 0 ? (
            <div style={{ padding: 40, textAlign: 'center', color: 'var(--muted)', fontSize: 14 }}>입출금 내역이 없습니다.</div>
          ) : flows.map((flow, i) => {
            const isDeposit = flow.type === 'DEPOSIT'
            return (
              <div key={flow.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '12px 24px', borderBottom: '1px solid var(--border)' }}>
                <div style={{ fontSize: 12, color: 'var(--muted)', width: 86, flexShrink: 0 }}>{flow.date.replace(/-/g, '.')}</div>
                <div style={{ fontSize: 11, fontWeight: 700, padding: '3px 8px', borderRadius: 5, flexShrink: 0, background: isDeposit ? 'rgba(0,192,135,0.14)' : 'rgba(232,64,64,0.14)', color: isDeposit ? 'var(--up)' : 'var(--down)' }}>
                  {isDeposit ? '입금' : '출금'}
                </div>
                <div style={{ flex: 1, fontSize: 13, color: flow.memo ? 'var(--text)' : 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {flow.memo || '—'}
                </div>
                <div style={{ fontSize: 14, fontWeight: 700, flexShrink: 0, color: isDeposit ? 'var(--up)' : 'var(--down)' }}>
                  {isDeposit ? '+' : '−'}{fmtKRW(flow.amount)}
                </div>
                <button onClick={() => onEdit(flow.id, flow)} style={{ padding: '2px 8px', borderRadius: 4, border: '1px solid var(--border)', background: 'transparent', color: 'var(--muted)', fontSize: 11, cursor: 'pointer', flexShrink: 0 }}>수정</button>
                {i === 0 && (
                  <button onClick={() => handleDelete(flow.id)} style={{ padding: '2px 8px', borderRadius: 4, border: '1px solid rgba(232,64,64,0.4)', background: 'transparent', color: 'var(--down)', fontSize: 11, cursor: 'pointer', flexShrink: 0 }}>삭제</button>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
