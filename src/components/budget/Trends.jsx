import { useCallback, useEffect, useMemo, useState } from 'react'

const fmt = (value) => `₩${Math.round(value || 0).toLocaleString('ko-KR')}`
const GROUPS = [
  { key: 'invest', label: '투자자산', color: 'var(--accent)' },
  { key: 'cash', label: '현금', color: 'var(--up)' },
  { key: 'savings', label: '예적금', color: '#b58cff' },
]

export default function Trends() {
  const now = new Date()
  const [mode, setMode] = useState('month')
  const [year, setYear] = useState(now.getFullYear())
  const [month, setMonth] = useState(now.getMonth() + 1)
  const [data, setData] = useState(null)
  const [chartData, setChartData] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const years = useMemo(() => {
    const end = now.getFullYear() + 3
    return Array.from({ length: end - 2026 + 1 }, (_, i) => 2026 + i)
  }, [now])

  const load = useCallback(async () => {
    setLoading(true); setError('')
    try {
      const getSnapshot = async (targetYear, targetMonth) => {
        const params = new URLSearchParams({ year: String(targetYear) })
        if (targetMonth) params.set('month', String(targetMonth))
        const response = await fetch(`/api/budget/trends?${params}`)
        const result = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(result.detail || '자산 추이를 불러오지 못했습니다.')
        return result
      }
      const body = await getSnapshot(year, mode === 'month' ? month : undefined)
      setData(body)
      const periods = mode === 'month'
        ? Array.from({ length: 12 }, (_, i) => ({ label: `${i + 1}월`, year, month: i + 1 }))
        : Array.from({ length: 5 }, (_, i) => ({ label: `${year - 4 + i}년`, year: year - 4 + i })).filter((p) => p.year >= 2026)
      const snapshots = await Promise.all(periods.map(async (period) => ({ ...period, ...(await getSnapshot(period.year, period.month)) })))
      setChartData(snapshots)
    } catch (e) { setError(e.message) }
    finally { setLoading(false) }
  }, [mode, year, month])

  useEffect(() => { load() }, [load])
  const period = mode === 'month' ? `${year}년 ${String(month).padStart(2, '0')}월` : `${year}년`

  return <div style={{ flex: 1, minHeight: 0, overflow: 'auto', padding: '26px 28px 36px' }}>
    <div style={{ maxWidth: 1120, margin: '0 auto' }}>
      <div style={{ display: 'flex', gap: 16, justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', marginBottom: 24 }}>
        <div>
          <div style={{ fontSize: 22, fontWeight: 750, letterSpacing: '-.03em' }}>{period} 자산 추이</div>
          <div style={{ marginTop: 7, fontSize: 13, color: 'var(--muted)' }}>선택 기간 말일 기준으로 자산별 잔액과 합계를 확인하세요.</div>
        </div>
        <PeriodPicker mode={mode} setMode={setMode} year={year} setYear={setYear} month={month} setMonth={setMonth} years={years} />
      </div>

      {loading ? <Loading /> : error ? <div style={{ color: 'var(--down)', fontSize: 14, padding: 24 }}>{error}</div> : <>
        <div style={{ background: 'linear-gradient(130deg, rgba(74,158,255,.17), rgba(74,158,255,.03))', border: '1px solid rgba(74,158,255,.35)', borderRadius: 16, padding: '22px 24px', marginBottom: 16 }}>
          <div style={{ color: 'var(--muted)', fontSize: 12, fontWeight: 700, letterSpacing: '.07em' }}>TOTAL ASSETS · {data.end_date}</div>
          <div style={{ marginTop: 7, fontSize: 31, fontWeight: 750, letterSpacing: '-.04em' }}>{fmt(data.grand_total)}</div>
        </div>
        <AssetChart data={chartData} mode={mode} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 14 }}>
          {GROUPS.map((group) => <GroupCard key={group.key} group={group} items={data.groups[group.key]} total={data.totals[group.key]} grandTotal={data.grand_total} />)}
        </div>
        <p style={{ color: 'var(--muted)', fontSize: 12, lineHeight: 1.6, margin: '18px 2px 0' }}>투자자산은 해당 시점의 매매·현금 흐름을 기준으로 수량을 재구성하며, 주식 평가액은 현재 저장된 시세와 환율을 사용합니다.</p>
      </>}
    </div>
  </div>
}

function AssetChart({ data, mode }) {
  const max = Math.max(...data.map((point) => Math.max(0, point.grand_total)), 1)
  return <section style={{ marginBottom: 16, padding: '20px 22px 18px', background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 14 }}>
    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
      <div><div style={{ fontWeight: 750, fontSize: 16 }}>{mode === 'month' ? '월별 자산군 추이' : '연도별 자산군 추이'}</div><div style={{ color: 'var(--muted)', fontSize: 12, marginTop: 5 }}>막대 높이는 총자산, 색상은 자산군별 구성입니다.</div></div>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>{GROUPS.map((group) => <span key={group.key} style={{ display: 'inline-flex', gap: 5, alignItems: 'center', color: 'var(--muted)', fontSize: 12 }}><i style={{ width: 8, height: 8, borderRadius: '50%', background: group.color }} />{group.label}</span>)}</div>
    </div>
    <div style={{ height: 258, marginTop: 18, paddingTop: 26, display: 'flex', alignItems: 'flex-end', gap: mode === 'month' ? 8 : 16, overflowX: 'auto', borderBottom: '1px solid var(--border)' }}>
      {data.map((point) => {
        const total = Math.max(0, point.grand_total)
        return <div key={point.label} style={{ flex: '1 0 46px', minWidth: 46, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', alignItems: 'center', position: 'relative' }}>
          <div style={{ position: 'absolute', bottom: `${Math.max(total / max * 100, total ? 5 : 0)}%`, transform: 'translateY(-7px)', fontSize: 10, fontWeight: 700, color: 'var(--muted)', whiteSpace: 'nowrap' }}>{total ? compactFmt(total) : '-'}</div>
          <div title={`${point.label} · ${fmt(point.grand_total)}`} style={{ width: '100%', maxWidth: 42, height: `${total / max * 100}%`, minHeight: total ? 3 : 0, borderRadius: '5px 5px 0 0', overflow: 'hidden', display: 'flex', flexDirection: 'column-reverse', background: 'var(--border)' }}>
            {GROUPS.map((group) => {
              const amount = Math.max(0, point.totals[group.key] || 0)
              return <span key={group.key} style={{ height: total ? `${amount / total * 100}%` : 0, background: group.color }} />
            })}
          </div>
          <span style={{ padding: '8px 0 0', color: 'var(--muted)', fontSize: 11, whiteSpace: 'nowrap' }}>{point.label}</span>
        </div>
      })}
    </div>
  </section>
}

function compactFmt(value) {
  if (value >= 100000000) return `₩${(value / 100000000).toFixed(1)}억`
  if (value >= 10000) return `₩${Math.round(value / 10000).toLocaleString('ko-KR')}만`
  return fmt(value)
}

function PeriodPicker({ mode, setMode, year, setYear, month, setMonth, years }) {
  const control = { height: 36, padding: '0 10px', color: 'var(--text)', background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 13, outline: 'none' }
  return <div style={{ display: 'flex', alignItems: 'center', gap: 7, padding: 4, border: '1px solid var(--border)', background: 'var(--panel)', borderRadius: 10 }}>
    <button onClick={() => setMode('month')} style={modeButton(mode === 'month')}>월별</button>
    <button onClick={() => setMode('year')} style={modeButton(mode === 'year')}>연도별</button>
    <span style={{ width: 1, height: 22, background: 'var(--border)', margin: '0 2px' }} />
    <select value={year} onChange={(e) => setYear(Number(e.target.value))} style={control}>{years.map((y) => <option key={y}>{y}</option>)}</select>
    {mode === 'month' && <select value={month} onChange={(e) => setMonth(Number(e.target.value))} style={control}>{Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}월</option>)}</select>}
  </div>
}

function modeButton(active) {
  return { height: 32, padding: '0 10px', cursor: 'pointer', border: 0, borderRadius: 7, background: active ? 'var(--accent)' : 'transparent', color: active ? '#fff' : 'var(--muted)', fontSize: 13, fontWeight: 700 }
}

function GroupCard({ group, items, total, grandTotal }) {
  const share = grandTotal ? Math.max(0, total / grandTotal * 100) : 0
  return <section style={{ minWidth: 0, background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 14, overflow: 'hidden' }}>
    <div style={{ padding: '18px 18px 16px', borderBottom: '1px solid var(--border)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', color: group.color, fontWeight: 750, fontSize: 13 }}><span>{group.label}</span><span>{share.toFixed(1)}%</span></div>
      <div style={{ marginTop: 8, fontSize: 21, fontWeight: 750, letterSpacing: '-.03em' }}>{fmt(total)}</div>
    </div>
    <div style={{ padding: '5px 18px 10px' }}>
      {items.length ? items.map((item) => <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '12px 0', borderBottom: '1px solid var(--border)', fontSize: 13 }}><span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--muted)' }}><span>{item.name}</span>{group.key === 'savings' && item.maturity_date && <small style={{ display: 'block', marginTop: 4, fontSize: 11 }}>만기 {item.maturity_date.replace(/-/g, '.')}</small>}</span><strong style={{ whiteSpace: 'nowrap' }}>{fmt(item.amount)}</strong></div>) : <div style={{ padding: '24px 0', color: 'var(--muted)', fontSize: 13, textAlign: 'center' }}>등록된 자산이 없습니다.</div>}
    </div>
    <div style={{ padding: '13px 18px', display: 'flex', justifyContent: 'space-between', background: 'var(--panel2)', fontSize: 13, fontWeight: 750 }}><span>{group.label} 합계</span><span>{fmt(total)}</span></div>
  </section>
}

function Loading() {
  return <div style={{ height: 260, display: 'grid', placeItems: 'center', color: 'var(--muted)', fontSize: 14 }}>자산 추이를 계산하는 중…</div>
}
