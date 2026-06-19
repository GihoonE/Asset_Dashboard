import { useState, useEffect, useCallback, useMemo } from 'react'
import Header from './components/Header'
import SummaryCards from './components/SummaryCards'
import Heatmap from './components/Heatmap'
import HoldingsTable from './components/HoldingsTable'
import TransactionTable from './components/TransactionTable'
import AddTransactionModal from './components/AddTransactionModal'
import Accounts from './components/Accounts'

function formatHolding(h) {
  const isKRW = h.currency === 'KRW'
  const price = isKRW
    ? `₩${Math.round(h.current_price).toLocaleString('ko-KR')}`
    : `$${h.current_price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  const avg = isKRW
    ? `₩${Math.round(h.avg_price).toLocaleString('ko-KR')}`
    : `$${h.avg_price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  const valRaw = h.qty * h.current_price
  const valLabel = isKRW
    ? `₩${Math.round(valRaw).toLocaleString('ko-KR')}`
    : `$${valRaw.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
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
  const [editTxData, setEditTxData] = useState(null)
  const [rawTransactions, setRawTransactions] = useState([])
  const [memoText, setMemoText] = useState(null)
  const [rawHoldings, setRawHoldings] = useState([])
  const [usdKrw, setUsdKrw] = useState(1334)
  const [transactions, setTransactions] = useState([])
  const [syncError, setSyncError] = useState(null)
  const [cash, setCash] = useState({ KRW: 0, USD: 0 })

  // Heatmap용 포맷 변환 — 주식 보유분 + 현금 포지션 병합
  const holdings = useMemo(() => {
    const stockItems = rawHoldings.map(formatHolding)
    const cashItems = []
    if (cash.KRW > 0) cashItems.push({
      ticker: 'KRW',
      name: '원화 현금',
      ret: 0,
      valKRW: cash.KRW,
      currency: 'KRW',
      isCash: true,
      price: `₩${Math.round(cash.KRW).toLocaleString('ko-KR')}`,
      valLabel: `₩${Math.round(cash.KRW).toLocaleString('ko-KR')}`,
    })
    if (cash.USD > 0) cashItems.push({
      ticker: 'USD',
      name: '달러 현금',
      ret: 0,
      valKRW: cash.USD * usdKrw,
      currency: 'USD',
      isCash: true,
      price: `$${cash.USD.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      valLabel: `$${cash.USD.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
    })
    return [...stockItems, ...cashItems]
  }, [rawHoldings, cash, usdKrw])

  const syncNow = useCallback(async () => {
    const applySuccess = (data) => {
      if (data.holdings) setRawHoldings(data.holdings)
      if (data.rate) setUsdKrw(data.rate)
      setSyncError(null)
    }
    try {
      const res = await fetch('/api/sync', { method: 'POST' })
      if (res.ok) { applySuccess(await res.json()); return }

      const err = await res.json().catch(() => ({}))
      const detail = err.detail || ''

      if (res.status === 401 && detail === 'TOKEN_EXPIRED') {
        // 토큰 만료 → 재발급 중 표시 후 자동 재시도 (서버가 캐시 무효화했으므로 재시도 시 재발급)
        setSyncError({ code: 401, msg: '토큰 만료 — 재발급 중...' })
        await new Promise((r) => setTimeout(r, 1500))
        try {
          const res2 = await fetch('/api/sync', { method: 'POST' })
          if (res2.ok) { applySuccess(await res2.json()); return }
          setSyncError({ code: 401, msg: 'API 키 인증 실패 — 재발급 필요' })
        } catch {
          setSyncError({ code: 0, msg: '백엔드 서버에 연결할 수 없습니다' })
        }
        return
      }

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
    setEditTxData(null)
    setModalOpen(true)
  }, [])

  const closeModal = useCallback(() => {
    setModalOpen(false)
    setModalInitial(null)
    setEditTxData(null)
  }, [])

  const handleEditTransaction = useCallback((id) => {
    const tx = rawTransactions.find((t) => t.id === id)
    if (tx) { setEditTxData(tx); setModalInitial(null); setModalOpen(true) }
  }, [rawTransactions])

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
      .then((data) => { setRawTransactions(data); setTransactions(data.map(formatTransaction)) })
      .catch(console.error)

    fetch('/api/cash')
      .then((r) => r.json())
      .then(setCash)
      .catch(console.error)
  }, [])

  // 거래 추가 후 holdings + transactions + cash 재로드
  const afterTransaction = useCallback(() => {
    Promise.all([
      fetch('/api/holdings').then((r) => r.json()),
      fetch('/api/transactions').then((r) => r.json()),
      fetch('/api/cash').then((r) => r.json()),
    ])
      .then(([h, t, c]) => {
        setRawHoldings(h)
        setRawTransactions(t)
        setTransactions(t.map(formatTransaction))
        setCash(c)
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
          <SummaryCards holdings={rawHoldings} usdKrw={usdKrw} cash={cash} />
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
          onEdit={handleEditTransaction}
        />
      )}

      {modalOpen && (
        <AddTransactionModal
          onClose={closeModal}
          onSave={afterTransaction}
          initialForm={modalInitial}
          transactionId={editTxData?.id}
          initialData={editTxData}
        />
      )}

      {tab === 'accounts' && <Accounts />}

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
