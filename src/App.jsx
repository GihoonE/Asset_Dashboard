import { useState, useEffect, useCallback, useMemo } from 'react'
import Header from './components/Header'
import SummaryCards from './components/SummaryCards'
import Heatmap from './components/Heatmap'
import HoldingsTable from './components/HoldingsTable'
import TransactionTable from './components/TransactionTable'
import AddTransactionModal from './components/AddTransactionModal'

function formatHolding(h) {
  const isKRW = h.currency === 'KRW'
  const price = isKRW
    ? `₩${Math.round(h.current_price).toLocaleString('ko-KR')}`
    : `$${h.current_price.toFixed(2)}`
  const avg = isKRW
    ? `₩${Math.round(h.avg_price).toLocaleString('ko-KR')}`
    : `$${h.avg_price.toFixed(2)}`
  const valRaw = h.qty * h.current_price
  const valLabel = isKRW
    ? `₩${Math.round(valRaw).toLocaleString('ko-KR')}`
    : `$${valRaw.toFixed(2)}`
  return { ...h, price, avg, qty: `${h.qty}주`, valLabel }
}

function formatTransaction(tx) {
  const isKRW = tx.currency === 'KRW'
  const price = isKRW
    ? `₩${Math.round(tx.price).toLocaleString('ko-KR')}`
    : `$${tx.price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  const total = isKRW
    ? `₩${Math.round(tx.total).toLocaleString('ko-KR')}`
    : `$${tx.total.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  return { ...tx, date: tx.date.replace(/-/g, '.'), qty: `${tx.qty}주`, price, total }
}

export default function App() {
  const [dark, setDark] = useState(true)
  const [tab, setTab] = useState('portfolio')
  const [filter, setFilter] = useState('전체')
  const [search, setSearch] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [modalInitial, setModalInitial] = useState(null)
  const [memoText, setMemoText] = useState(null)
  const [rawHoldings, setRawHoldings] = useState([])
  const [usdKrw, setUsdKrw] = useState(1334)
  const [transactions, setTransactions] = useState([])
  const [syncError, setSyncError] = useState(null)

  // Heatmap용 포맷 변환 — rawHoldings 바뀔 때만 재계산
  const holdings = useMemo(() => rawHoldings.map(formatHolding), [rawHoldings])

  const syncNow = useCallback(async () => {
    try {
      const res = await fetch('/api/sync', { method: 'POST' })
      if (res.ok) {
        const data = await res.json()
        if (data.holdings) setRawHoldings(data.holdings)
        if (data.rate) setUsdKrw(data.rate)
        setSyncError(null)
        return
      }
      const err = await res.json().catch(() => ({}))
      const detail = err.detail || ''
      if (res.status === 401) setSyncError({ code: 401, msg: 'API 키 인증 실패 — 재발급 필요' })
      else if (res.status === 429) setSyncError({ code: 429, msg: '요청 한도 초과 — 잠시 후 자동 재시도' })
      else if (res.status === 503) setSyncError({ code: 503, msg: '인터넷 연결을 확인해주세요' })
      else if (res.status === 502) setSyncError({ code: 502, msg: 'Toss 서버 오류 — 잠시 후 재시도' })
      else setSyncError({ code: res.status, msg: detail || `서버 오류 (${res.status})` })
    } catch {
      setSyncError({ code: 0, msg: '백엔드 서버에 연결할 수 없습니다' })
    }
  }, [])

  const openModal = useCallback((preset = null) => {
    setModalInitial(preset)
    setModalOpen(true)
  }, [])

  const closeModal = useCallback(() => {
    setModalOpen(false)
    setModalInitial(null)
  }, [])

  const toggleTheme = useCallback(() => setDark((d) => !d), [])

  // 초기 로드
  useEffect(() => {
    fetch('/api/holdings')
      .then((r) => r.json())
      .then(setRawHoldings)
      .catch(console.error)

    fetch('/api/settings/usd_krw_rate')
      .then((r) => r.json())
      .then((d) => { if (d.value) setUsdKrw(parseFloat(d.value)) })
      .catch(console.error)

    fetch('/api/transactions')
      .then((r) => r.json())
      .then((data) => setTransactions(data.map(formatTransaction)))
      .catch(console.error)
  }, [])

  // 거래 추가 후 holdings + transactions 재로드
  const afterTransaction = useCallback(() => {
    Promise.all([
      fetch('/api/holdings').then((r) => r.json()),
      fetch('/api/transactions').then((r) => r.json()),
    ])
      .then(([h, t]) => {
        setRawHoldings(h)
        setTransactions(t.map(formatTransaction))
      })
      .catch(console.error)
    setFilter('전체')
    closeModal()
  }, [closeModal])

  return (
    <div
      className="app"
      data-theme={dark ? 'dark' : 'light'}
      style={{
        height: '100vh',
        display: 'flex',
        flexDirection: 'column',
        background: 'var(--bg)',
        color: 'var(--text)',
        fontFamily: "'Inter', 'Pretendard', sans-serif",
        overflow: 'hidden',
        fontVariantNumeric: 'tabular-nums',
      }}
    >
      <Header tab={tab} dark={dark} onTab={setTab} onToggleTheme={toggleTheme} />

      {tab === 'portfolio' && (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            flex: 1,
            minHeight: 0,
            padding: '16px 22px 22px',
            gap: 16,
          }}
        >
          <SummaryCards holdings={rawHoldings} usdKrw={usdKrw} />
          <Heatmap holdings={holdings} onSync={syncNow} syncError={syncError} onAdd={openModal} />
        </div>
      )}

      {tab === 'holdings' && (
        <HoldingsTable holdings={rawHoldings} onAdd={openModal} />
      )}

      {tab === 'history' && (
        <TransactionTable
          transactions={transactions}
          filter={filter}
          setFilter={setFilter}
          search={search}
          setSearch={setSearch}
          onAdd={openModal}
          onOpenMemo={setMemoText}
        />
      )}

      {modalOpen && <AddTransactionModal onClose={closeModal} onSave={afterTransaction} initialForm={modalInitial} />}

      {memoText != null && <MemoModal text={memoText} onClose={() => setMemoText(null)} />}
    </div>
  )
}

function MemoModal({ text, onClose }) {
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
          width: 420,
          maxWidth: '92vw',
          background: 'var(--panel2)',
          border: '1px solid var(--border)',
          borderRadius: 16,
          padding: 24,
          boxShadow: '0 24px 70px rgba(0,0,0,0.55)',
        }}
      >
        <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 10 }}>거래일지</div>
        <div style={{ fontSize: 15, lineHeight: 1.6, fontStyle: 'italic' }}>{text}</div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 20 }}>
          <button
            onClick={onClose}
            style={{
              background: 'transparent',
              border: '1px solid var(--border)',
              color: 'var(--text)',
              borderRadius: 8,
              padding: '8px 16px',
              fontSize: 14,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            닫기
          </button>
        </div>
      </div>
    </div>
  )
}
