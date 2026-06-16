import { useState } from 'react'
import Header from './components/Header'
import SummaryCards from './components/SummaryCards'
import Heatmap from './components/Heatmap'
import TransactionTable from './components/TransactionTable'
import AddTransactionModal from './components/AddTransactionModal'
import { holdings, initialTransactions } from './data'

export default function App() {
  const [dark, setDark] = useState(true)
  const [tab, setTab] = useState('portfolio')
  const [filter, setFilter] = useState('전체')
  const [search, setSearch] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [memo, setMemo] = useState(null)
  const [transactions, setTransactions] = useState(initialTransactions)

  const addTransaction = (tx) => {
    setTransactions((prev) => [tx, ...prev])
    setFilter('전체')
    setModalOpen(false)
  }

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
      <Header tab={tab} dark={dark} onTab={setTab} onToggleTheme={() => setDark((d) => !d)} />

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
          <SummaryCards />
          <Heatmap holdings={holdings} />
        </div>
      )}

      {tab === 'history' && (
        <TransactionTable
          transactions={transactions}
          filter={filter}
          setFilter={setFilter}
          search={search}
          setSearch={setSearch}
          onAdd={() => setModalOpen(true)}
          onOpenMemo={setMemo}
        />
      )}

      {modalOpen && <AddTransactionModal onClose={() => setModalOpen(false)} onSave={addTransaction} />}

      {memo != null && <MemoModal text={memo} onClose={() => setMemo(null)} />}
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
