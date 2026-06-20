import { useCallback, useEffect, useMemo, useState } from 'react'
import { SleepingDog } from './SleepingDog'

const won = (n) => `${n >= 0 ? '+' : '-'}₩${Math.abs(Math.round(n || 0)).toLocaleString('ko-KR')}`
const money = (n, currency) => currency === 'USD'
  ? `${n >= 0 ? '+' : '-'}$${Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: 2 })}`
  : won(n)

export default function RealizedProfits() {
  const now = new Date()
  const [year, setYear] = useState(now.getFullYear())
  const [data, setData] = useState({ series: [], records: [] })
  const [selectedMonth, setSelectedMonth] = useState(null)
  const [loading, setLoading] = useState(true)
  const years = Array.from({ length: Math.max(now.getFullYear() + 5 - 2026 + 1, 1) }, (_, i) => 2026 + i)

  const load = useCallback(async () => {
    setLoading(true); setSelectedMonth(null)
    try {
      const res = await fetch(`/api/realized-profits?year=${year}`)
      if (!res.ok) throw new Error()
      setData(await res.json())
    } catch { setData({ series: [], records: [] }) }
    finally { setLoading(false) }
  }, [year])
  useEffect(() => { load() }, [load])

  const total = useMemo(() => data.records.reduce((sum, record) => sum + record.profit_krw, 0), [data])
  const records = selectedMonth ? data.records.filter((record) => record.date.startsWith(selectedMonth)) : []
  return <div style={{ flex: 1, minHeight: 0, overflow: 'auto', padding: '42px 28px 56px' }}>
    <main style={{ width: '100%', maxWidth: 960, margin: '0 auto' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 18, margin: '0 12px 30px' }}>
        <div>
          <div style={{ color: 'var(--muted)', fontSize: 12, fontWeight: 750, letterSpacing: '.09em' }}>REALIZED PROFIT</div>
          <h1 style={{ margin: '8px 0 0', fontSize: 27, letterSpacing: '-.04em' }}>{year}년 실현손익</h1>
          <div style={{ marginTop: 9, fontSize: 14, color: total >= 0 ? 'var(--up)' : 'var(--down)', fontWeight: 650 }}>연간 누적 {won(total)}</div>
        </div>
        <select value={year} onChange={(e) => setYear(Number(e.target.value))} style={{ height: 38, padding: '0 11px', border: '1px solid var(--border)', borderRadius: 8, background: 'var(--panel)', color: 'var(--text)', fontSize: 14, fontWeight: 650 }}>{years.map((item) => <option key={item} value={item}>{item}년</option>)}</select>
      </header>

      {loading ? <div style={{ height: 310, display: 'grid', placeItems: 'center', color: 'var(--muted)', fontSize: 14 }}>실현손익을 계산하는 중…</div> : !data.records.length ? <div style={{ minHeight: 470, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: 'var(--muted)' }}><SleepingDog /><div style={{ marginTop: -12, fontSize: 14 }}>이 해에는 아직 실현된 손익이 없어요.</div><div style={{ marginTop: 6, fontSize: 12, opacity: .72 }}>매도 거래가 생기면 월별 실현손익을 보여드릴게요.</div></div> : <>
        <section style={{ padding: '30px 36px 27px', border: '1px solid var(--border)', borderRadius: 18, background: 'var(--panel)', boxShadow: '0 12px 35px rgba(0,0,0,.08)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--muted)', fontSize: 12 }}><span>월별 실현손익</span><span>막대를 선택해 거래를 확인하세요</span></div>
          <ProfitChart series={data.series} selected={selectedMonth} onSelect={setSelectedMonth} />
        </section>
        <section style={{ marginTop: 22, border: '1px solid var(--border)', borderRadius: 16, overflow: 'hidden', background: 'var(--panel)' }}>
          {selectedMonth ? <ProfitRecords records={records} label={`${selectedMonth.slice(-2)}월`} /> : <div style={{ padding: '42px 20px', textAlign: 'center', color: 'var(--muted)', fontSize: 13 }}>위 그래프에서 월을 선택하면 해당 월의 실현 거래를 보여드립니다.</div>}
        </section>
      </>}
    </main>
  </div>
}

function ProfitChart({ series, selected, onSelect }) {
  const max = Math.max(...series.map((item) => Math.abs(item.value)), 1)
  return <div style={{ height: 255, margin: '28px 4px 0', display: 'flex', alignItems: 'stretch', gap: 15, borderBottom: '1px solid var(--border)' }}>{series.map((item) => {
    const positive = item.value >= 0
    const height = Math.max(Math.abs(item.value) / max * 72, item.value ? 4 : 0)
    return <button key={item.key} onClick={() => onSelect(selected === item.key ? null : item.key)} title={`${item.label} ${won(item.value)}`} style={{ flex: 1, minWidth: 34, border: 0, background: 'transparent', cursor: 'pointer', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', alignItems: 'center', padding: '0 0 23px', color: 'var(--muted)', position: 'relative' }}>
      <span style={{ marginBottom: 9, fontSize: 10, fontWeight: 750, whiteSpace: 'nowrap', color: positive ? 'var(--up)' : 'var(--down)', opacity: item.value ? 1 : 0 }}>{won(item.value)}</span>
      <span style={{ width: '100%', maxWidth: 43, height: `${height}%`, background: positive ? 'var(--up)' : 'var(--down)', borderRadius: '6px 6px 1px 1px', opacity: selected && selected !== item.key ? .22 : 1, boxShadow: selected === item.key ? `0 0 0 3px ${positive ? 'rgba(0,192,135,.16)' : 'rgba(232,64,64,.14)'}` : 'none', transition: 'height .2s, opacity .16s, box-shadow .16s' }} />
      <span style={{ position: 'absolute', bottom: 3, fontSize: 11, fontWeight: selected === item.key ? 750 : 500, color: selected === item.key ? 'var(--text)' : 'var(--muted)' }}>{item.label}</span>
    </button>
  })}</div>
}

function ProfitRecords({ records, label }) {
  return <div>
    <div style={{ padding: '15px 22px', borderBottom: '1px solid var(--border)', fontSize: 15, fontWeight: 750 }}>{label} 실현 거래 <span style={{ color: 'var(--muted)', fontSize: 12, fontWeight: 500 }}>{records.length}건</span></div>
    {records.length ? records.map((record) => <div key={record.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 18, padding: '15px 22px', borderBottom: '1px solid var(--border)' }}><div><strong style={{ fontSize: 14 }}>{record.ticker}</strong><span style={{ marginLeft: 8, color: 'var(--muted)', fontSize: 12 }}>{record.name} · {record.qty}주 · {record.date}</span></div><div style={{ textAlign: 'right' }}><div style={{ color: record.profit >= 0 ? 'var(--up)' : 'var(--down)', fontWeight: 750 }}>{money(record.profit, record.currency)}</div><div style={{ marginTop: 3, color: 'var(--muted)', fontSize: 11 }}>수익률 {record.return_pct >= 0 ? '+' : ''}{record.return_pct.toFixed(2)}%</div></div></div>) : <div style={{ padding: 34, textAlign: 'center', color: 'var(--muted)', fontSize: 13 }}>이 달에는 실현 거래가 없습니다.</div>}
  </div>
}
