import { useState, useEffect, useCallback, useMemo } from 'react'
import EntryModal from './EntryModal'

const fmtCell = (n) => Math.round(n).toLocaleString('ko-KR')
const fmtAmt  = (n) => `₩${Math.round(n).toLocaleString('ko-KR')}`
const WEEK = ['일', '월', '화', '수', '목', '금', '토']

function toDateStr(year, month, day) {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}
function dateLabel(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number)
  const dow = new Date(y, m - 1, d).getDay()
  return `${m}월 ${d}일 (${WEEK[dow]})`
}

export default function Expenses() {
  const today = new Date()
  const [year, setYear]             = useState(today.getFullYear())
  const [month, setMonth]           = useState(today.getMonth() + 1)
  const [entries, setEntries]       = useState([])
  const [transfers, setTransfers]   = useState([])
  const [selectedDate, setSelectedDate] = useState(null)
  const [modal, setModal]           = useState(null)

  const todayStr = toDateStr(today.getFullYear(), today.getMonth() + 1, today.getDate())

  const loadData = useCallback(() => {
    fetch(`/api/budget/entries?year=${year}&month=${month}`)
      .then((r) => r.json()).then(setEntries).catch(console.error)
    fetch(`/api/budget/transfers?year=${year}&month=${month}`)
      .then((r) => r.json()).then(setTransfers).catch(console.error)
  }, [year, month])

  useEffect(() => { loadData() }, [loadData])

  const prevMonth = () => {
    if (month === 1) { setYear((y) => y - 1); setMonth(12) } else setMonth((m) => m - 1)
    setSelectedDate(null)
  }
  const nextMonth = () => {
    if (month === 12) { setYear((y) => y + 1); setMonth(1) } else setMonth((m) => m + 1)
    setSelectedDate(null)
  }

  // entries + transfers 병합 — 날짜별 집계
  const dayMap = useMemo(() => {
    const map = {}
    const ensure = (date) => {
      if (!map[date]) map[date] = { income: 0, expense: 0, items: [] }
    }
    for (const e of entries) {
      ensure(e.date)
      if (e.type === 'INCOME') map[e.date].income += e.amount
      else map[e.date].expense += e.amount
      map[e.date].items.push({ ...e, _kind: 'entry' })
    }
    for (const t of transfers) {
      ensure(t.date)
      map[t.date].items.push({ ...t, _kind: 'transfer', type: 'TRANSFER' })
    }
    // 날짜 내 정렬: id 오름차순
    for (const d of Object.values(map)) d.items.sort((a, b) => a.id - b.id)
    return map
  }, [entries, transfers])

  const monthIncome  = useMemo(() => entries.filter((e) => e.type === 'INCOME').reduce((s, e) => s + e.amount, 0), [entries])
  const monthExpense = useMemo(() => entries.filter((e) => e.type === 'EXPENSE').reduce((s, e) => s + e.amount, 0), [entries])

  const { calCells, numRows } = useMemo(() => {
    const firstDay    = new Date(year, month - 1, 1).getDay()
    const daysInMonth = new Date(year, month, 0).getDate()
    const rows  = Math.ceil((firstDay + daysInMonth) / 7)
    const cells = Array.from({ length: rows * 7 }, (_, i) => {
      const d = i - firstDay + 1
      return d >= 1 && d <= daysInMonth ? d : null
    })
    return { calCells: cells, numRows: rows }
  }, [year, month])

  const daysInMonth = useMemo(() => new Date(year, month, 0).getDate(), [year, month])

  const knownCategories = useMemo(
    () => [...new Set(entries.map((e) => e.category).filter(Boolean))],
    [entries]
  )
  const selectedItems = useMemo(
    () => selectedDate ? (dayMap[selectedDate]?.items ?? []) : [],
    [selectedDate, dayMap]
  )

  const handleDeleteEntry = async (id) => {
    if (!confirm('이 내역을 삭제하시겠습니까?')) return
    await fetch(`/api/budget/entries/${id}`, { method: 'DELETE' })
    loadData()
  }

  const handleDeleteTransfer = async (id) => {
    if (!confirm('이 이체 내역을 삭제하시겠습니까?')) return
    await fetch(`/api/budget/transfers/${id}`, { method: 'DELETE' })
    loadData()
  }

  const toggleDate = (ds) => setSelectedDate((prev) => prev === ds ? null : ds)

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, overflow: 'hidden' }}>

      {/* ── 월 헤더 ── */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '13px 24px 11px', borderBottom: '1px solid var(--border)', flexShrink: 0,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button onClick={prevMonth} style={navBtnStyle}>‹</button>
          <span style={{ fontSize: 16, fontWeight: 700, minWidth: 82, textAlign: 'center' }}>{year}년 {month}월</span>
          <button onClick={nextMonth} style={navBtnStyle}>›</button>
        </div>
        <div style={{ display: 'flex', gap: 20 }}>
          <SummaryChip label="수입"  amount={monthIncome}  color="var(--up)"   sign="+" />
          <SummaryChip label="지출"  amount={monthExpense} color="var(--down)" sign="-" />
          <SummaryChip label="합계" abs
            amount={monthIncome - monthExpense}
            color={(monthIncome - monthExpense) >= 0 ? 'var(--up)' : 'var(--down)'}
            sign={(monthIncome - monthExpense) >= 0 ? '+' : '-'}
          />
        </div>
      </div>

      {/* ── 상단: 캘린더 + 일별 차트 ── */}
      <div style={{ flex: 3, display: 'flex', borderBottom: '1px solid var(--border)', minHeight: 0, overflow: 'hidden' }}>

        {/* 캘린더 */}
        <div style={{ flex: 3, display: 'flex', flexDirection: 'column', padding: '10px 10px 6px', minHeight: 0 }}>
          {/* 요일 헤더 */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', flexShrink: 0 }}>
            {WEEK.map((d, i) => (
              <div key={d} style={{
                textAlign: 'center', padding: '4px 0 9px',
                fontSize: 11, fontWeight: 600,
                color: i === 0 ? 'var(--down)' : i === 6 ? 'var(--accent)' : 'var(--muted)',
              }}>
                {d}
              </div>
            ))}
          </div>

          {/* 날짜 그리드 */}
          <div style={{
            flex: 1, minHeight: 0,
            display: 'grid',
            gridTemplateColumns: 'repeat(7, 1fr)',
            gridTemplateRows: `repeat(${numRows}, 1fr)`,
            gap: 0,
            borderTop: '1px dashed var(--border)',
            borderLeft: '1px dashed var(--border)',
          }}>
            {calCells.map((day, i) => {
              if (!day) return <div key={i} style={{ borderRight: '1px dashed var(--border)', borderBottom: '1px dashed var(--border)' }} />

              const ds         = toDateStr(year, month, day)
              const data       = dayMap[ds]
              const isToday    = ds === todayStr
              const isSelected = ds === selectedDate
              const isSun      = i % 7 === 0
              const isSat      = i % 7 === 6

              return (
                <div
                  key={i}
                  onClick={() => toggleDate(ds)}
                  style={{
                    padding: '7px 4px 5px',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 2,
                    borderRight: '1px dashed var(--border)',
                    borderBottom: '1px dashed var(--border)',
                    borderRadius: 10,
                    background: isSelected ? 'var(--panel)' : 'transparent',
                    boxShadow: isSelected ? '0 2px 14px rgba(0,0,0,0.32)' : 'none',
                    transition: 'background .12s, box-shadow .12s',
                    position: 'relative',
                    zIndex: isSelected ? 1 : 0,
                  }}
                  onMouseEnter={(e) => { if (!isSelected) e.currentTarget.style.background = 'rgba(128,128,128,0.07)' }}
                  onMouseLeave={(e) => { if (!isSelected) e.currentTarget.style.background = 'transparent' }}
                >
                  {/* 날짜 숫자 */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
                    <span style={{
                      fontSize: 14, fontWeight: isToday ? 700 : 500, lineHeight: 1,
                      color: isToday ? 'var(--accent)'
                        : isSun ? 'var(--down)'
                        : isSat ? 'var(--accent)'
                        : 'var(--text)',
                    }}>
                      {day}
                    </span>
                    {isToday && (
                      <span style={{ width: 4, height: 4, borderRadius: '50%', background: 'var(--accent)', flexShrink: 0 }} />
                    )}
                  </div>

                  {/* 수입 */}
                  {data?.income > 0 && (
                    <span style={{ fontSize: 9.5, color: 'var(--up)', fontWeight: 600, lineHeight: 1.2, letterSpacing: '-0.01em' }}>
                      +{fmtCell(data.income)}
                    </span>
                  )}
                  {/* 지출 */}
                  {data?.expense > 0 && (
                    <span style={{ fontSize: 9.5, color: 'var(--down)', fontWeight: 600, lineHeight: 1.2, letterSpacing: '-0.01em' }}>
                      -{fmtCell(data.expense)}
                    </span>
                  )}
                </div>
              )
            })}
          </div>
        </div>

        {/* 일별 지출 차트 */}
        <DailyChart
          dayMap={dayMap}
          year={year}
          month={month}
          daysInMonth={daysInMonth}
          todayStr={todayStr}
          selectedDate={selectedDate}
          onSelectDate={toggleDate}
        />
      </div>

      {/* ── 하단: 선택된 날짜 거래 내역 ── */}
      <div style={{ flex: 2, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        {selectedDate ? (
          <>
            <div style={{
              padding: '13px 24px 11px', borderBottom: '1px solid var(--border)', flexShrink: 0,
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            }}>
              <div>
                <div style={{ fontSize: 15, fontWeight: 700 }}>{dateLabel(selectedDate)}</div>
                <div style={{ fontSize: 12, marginTop: 4, display: 'flex', gap: 12 }}>
                  {dayMap[selectedDate]?.income  > 0 && <span style={{ color: 'var(--up)' }}>+{fmtAmt(dayMap[selectedDate].income)}</span>}
                  {dayMap[selectedDate]?.expense > 0 && <span style={{ color: 'var(--down)' }}>-{fmtAmt(dayMap[selectedDate].expense)}</span>}
                  {!dayMap[selectedDate] && <span style={{ color: 'var(--muted)' }}>내역 없음</span>}
                </div>
              </div>
              <button
                onClick={() => setModal({ mode: 'add', date: selectedDate })}
                style={{ padding: '7px 14px', borderRadius: 8, border: 'none', background: 'var(--accent)', color: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}
              >
                + 내역 추가
              </button>
            </div>

            <div style={{ flex: 1, overflowY: 'auto' }}>
              {selectedItems.length === 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'var(--muted)', fontSize: 13, gap: 8 }}>
                  <span style={{ fontSize: 26, opacity: 0.35 }}>✦</span>
                  아직 내역이 없습니다
                </div>
              ) : selectedItems.map((item) =>
                item._kind === 'transfer' ? (
                  <TransferRow key={`t-${item.id}`} transfer={item}
                    onDelete={() => handleDeleteTransfer(item.id)}
                  />
                ) : (
                  <EntryRow key={`e-${item.id}`} entry={item}
                    onEdit={() => setModal({ mode: 'edit', entry: item })}
                    onDelete={() => handleDeleteEntry(item.id)}
                  />
                )
              )}
            </div>
          </>
        ) : (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: 'var(--muted)', fontSize: 13, gap: 8, opacity: 0.45 }}>
            <span style={{ fontSize: 22 }}>↑</span>
            날짜를 선택하면 내역이 표시됩니다
          </div>
        )}
      </div>

      {modal && (
        <EntryModal
          mode={modal.mode}
          date={modal.mode === 'add' ? modal.date : modal.entry?.date}
          entry={modal.mode === 'edit' ? modal.entry : null}
          categories={knownCategories}
          onClose={() => setModal(null)}
          onSave={() => { setModal(null); loadData() }}
        />
      )}
    </div>
  )
}

// ── 누적 지출/수입 라인 차트 ────────────────────────────────────────

function DailyChart({ dayMap, year, month, daysInMonth, todayStr, selectedDate, onSelectDate }) {
  const dailyData = useMemo(() =>
    Array.from({ length: daysInMonth }, (_, i) => {
      const day = i + 1
      const ds  = toDateStr(year, month, day)
      return { day, ds, expense: dayMap[ds]?.expense ?? 0, income: dayMap[ds]?.income ?? 0 }
    }),
    [daysInMonth, dayMap, year, month]
  )

  const fmtShort = (n) => {
    if (n >= 10000000) return `${Math.round(n / 10000000)}천만`
    if (n >= 1000000)  return `${Math.round(n / 1000000)}백만`
    if (n >= 10000)    return `${Math.round(n / 10000)}만`
    return fmtCell(n)
  }

  // 지출·수입 누적 계산 — 이번달 미래 날짜는 오늘 기준값으로 고정
  const { expChart, incChart } = useMemo(() => {
    const [ty, tm, td] = todayStr.split('-').map(Number)
    const isCurrentMonth = year === ty && month === tm
    let cumExp = 0, cumInc = 0
    const rawExp = [], rawInc = []
    for (const { day, ds, expense, income } of dailyData) {
      const isFuture = isCurrentMonth && day > td
      if (!isFuture) { cumExp += expense; cumInc += income }
      rawExp.push({ day, ds, value: cumExp })
      rawInc.push({ day, ds, value: cumInc })
    }
    const todayExp = isCurrentMonth ? (rawExp.find((d) => d.ds === todayStr)?.value ?? cumExp) : cumExp
    const todayInc = isCurrentMonth ? (rawInc.find((d) => d.ds === todayStr)?.value ?? cumInc) : cumInc
    const flatten = (arr, todayCum) => arr.map((d) => ({
      ...d,
      value: isCurrentMonth && d.day > td ? todayCum : d.value,
    }))
    return { expChart: flatten(rawExp, todayExp), incChart: flatten(rawInc, todayInc) }
  }, [dailyData, todayStr, year, month])

  const maxValue = useMemo(() =>
    Math.max(...expChart.map((d) => d.value), ...incChart.map((d) => d.value), 1),
    [expChart, incChart]
  )

  // viewBox 1000×1000, 상단 20% 여백
  const TOP_PAD = 200
  const xOf = (i) => (i / Math.max(daysInMonth - 1, 1)) * 1000
  const yOf = (val) => TOP_PAD + (1 - val / maxValue) * (1000 - TOP_PAD)

  const makeLine  = (data) => data.map(({ value }, i) => `${xOf(i)},${yOf(value)}`).join(' ')
  const makeArea  = (data) => [
    `M ${xOf(0)},1000`,
    ...data.map(({ value }, i) => `L ${xOf(i)},${yOf(value)}`),
    `L ${xOf(daysInMonth - 1)},1000 Z`,
  ].join(' ')

  const selectedIdx = selectedDate ? expChart.findIndex((d) => d.ds === selectedDate) : -1
  const todayIdx    = expChart.findIndex((d) => d.ds === todayStr)

  return (
    <div style={{
      flex: 2, borderLeft: '1px solid var(--border)',
      display: 'flex', flexDirection: 'column',
      padding: '14px 14px 8px', minHeight: 0,
    }}>
      {/* 헤더 + 범례 */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexShrink: 0 }}>
        <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)', letterSpacing: '0.06em', textTransform: 'uppercase' }}>누적</span>
        <div style={{ display: 'flex', gap: 10 }}>
          <LegendDot color="var(--down)"   label="지출" />
          <LegendDot color="var(--accent)" label="수입" />
        </div>
      </div>

      {/* SVG 라인 차트 */}
      <div
        style={{ flex: 1, minHeight: 0, position: 'relative', cursor: 'crosshair' }}
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect()
          const idx  = Math.max(0, Math.min(daysInMonth - 1, Math.round((e.clientX - rect.left) / rect.width * (daysInMonth - 1))))
          onSelectDate(expChart[idx].ds)
        }}
      >
        <svg
          viewBox="0 0 1000 1000"
          preserveAspectRatio="none"
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
        >
          <defs>
            <linearGradient id="exp-area-g" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--down)"   stopOpacity="0.18" />
              <stop offset="100%" stopColor="var(--down)" stopOpacity="0.02" />
            </linearGradient>
            <linearGradient id="inc-area-g" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--accent)"   stopOpacity="0.15" />
              <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {/* 수입 면적 + 선 */}
          <path d={makeArea(incChart)} fill="url(#inc-area-g)" />
          <polyline points={makeLine(incChart)} fill="none"
            stroke="var(--accent)" strokeWidth="1.8" opacity="0.8"
            strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />

          {/* 지출 면적 + 선 */}
          <path d={makeArea(expChart)} fill="url(#exp-area-g)" />
          <polyline points={makeLine(expChart)} fill="none"
            stroke="var(--down)" strokeWidth="1.8" opacity="0.85"
            strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />

          {/* 오늘 수직선 */}
          {todayIdx >= 0 && (
            <line x1={xOf(todayIdx)} y1={0} x2={xOf(todayIdx)} y2={1000}
              stroke="var(--muted)" strokeWidth="1" strokeDasharray="6 5" opacity="0.4"
              vectorEffect="non-scaling-stroke" />
          )}

          {/* 선택 날짜 수직선 */}
          {selectedIdx >= 0 && (
            <line x1={xOf(selectedIdx)} y1={0} x2={xOf(selectedIdx)} y2={1000}
              stroke="var(--muted)" strokeWidth="1" strokeDasharray="6 5" opacity="0.5"
              vectorEffect="non-scaling-stroke" />
          )}

          {/* 선택 날짜 점 — 지출(빨강) + 수입(파랑) */}
          {selectedIdx >= 0 && (() => {
            const expVal = expChart[selectedIdx].value
            const incVal = incChart[selectedIdx].value
            return <>
              {expVal > 0 && <circle cx={xOf(selectedIdx)} cy={yOf(expVal)} r="9"
                fill="var(--down)" stroke="var(--bg)" strokeWidth="3" vectorEffect="non-scaling-stroke" />}
              {incVal > 0 && <circle cx={xOf(selectedIdx)} cy={yOf(incVal)} r="9"
                fill="var(--accent)" stroke="var(--bg)" strokeWidth="3" vectorEffect="non-scaling-stroke" />}
            </>
          })()}
        </svg>
      </div>

      {/* X축 날짜 레이블 */}
      <div style={{ flexShrink: 0, height: 16, position: 'relative', marginTop: 4 }}>
        {dailyData.map(({ day, ds }, i) => {
          const showLabel  = day === 1 || day % 5 === 0 || day === daysInMonth
          const isToday    = ds === todayStr
          const isSelected = ds === selectedDate
          if (!showLabel && !isToday) return null
          return (
            <span key={day} style={{
              position: 'absolute', left: `${(i / Math.max(daysInMonth - 1, 1)) * 100}%`,
              transform: 'translateX(-50%)', fontSize: 9, lineHeight: 1, whiteSpace: 'nowrap',
              color: isToday ? 'var(--accent)' : isSelected ? 'var(--muted)' : 'var(--muted)',
              fontWeight: isToday || isSelected ? 700 : 400,
            }}>
              {day}
            </span>
          )
        })}
      </div>
    </div>
  )
}

function LegendDot({ color, label }) {
  return (
    <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 10, color: 'var(--muted)' }}>
      <span style={{ width: 6, height: 6, borderRadius: '50%', background: color, flexShrink: 0 }} />
      {label}
    </span>
  )
}

// ── 서브 컴포넌트 ──────────────────────────────────────────────────

const navBtnStyle = {
  background: 'transparent', border: 'none',
  color: 'var(--muted)', fontSize: 22,
  cursor: 'pointer', lineHeight: 1, padding: '0 4px',
}

function SummaryChip({ label, amount, color, sign, abs }) {
  const display = abs ? Math.abs(amount) : amount
  return (
    <span style={{ fontSize: 13 }}>
      <span style={{ color: 'var(--muted)', marginRight: 5 }}>{label}</span>
      <span style={{ color, fontWeight: 700 }}>{sign}{fmtAmt(display)}</span>
    </span>
  )
}

function TransferRow({ transfer, onDelete }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 24px', borderBottom: '1px solid var(--border)' }}>
      <div style={{
        width: 34, height: 34, borderRadius: 10, flexShrink: 0,
        background: 'rgba(74,158,255,0.12)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 14, color: 'var(--accent)',
      }}>
        ⇄
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)' }}>
          {transfer.from_name} → {transfer.to_name}
        </div>
        {transfer.memo && (
          <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {transfer.memo}
          </div>
        )}
      </div>
      <div style={{ fontSize: 14, fontWeight: 700, flexShrink: 0, color: 'var(--accent)' }}>
        {fmtAmt(transfer.amount)}
      </div>
      <button onClick={onDelete} style={rowBtn(true)}>삭제</button>
    </div>
  )
}

function EntryRow({ entry, onEdit, onDelete }) {
  const isIncome = entry.type === 'INCOME'
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 24px', borderBottom: '1px solid var(--border)' }}>
      <div style={{
        width: 34, height: 34, borderRadius: 10, flexShrink: 0,
        background: isIncome ? 'rgba(0,192,135,0.12)' : 'rgba(232,64,64,0.12)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 14, color: isIncome ? 'var(--up)' : 'var(--down)',
      }}>
        {isIncome ? '↑' : '↓'}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: entry.category ? 'var(--text)' : 'var(--muted)' }}>
          {entry.category || '(카테고리 없음)'}
        </div>
        {entry.description && (
          <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {entry.description}
          </div>
        )}
      </div>
      <div style={{ fontSize: 14, fontWeight: 700, flexShrink: 0, color: isIncome ? 'var(--up)' : 'var(--down)' }}>
        {isIncome ? '+' : '-'}{fmtAmt(entry.amount)}
      </div>
      <button onClick={onEdit}   style={rowBtn(false)}>수정</button>
      <button onClick={onDelete} style={rowBtn(true)}>삭제</button>
    </div>
  )
}

const rowBtn = (danger) => ({
  padding: '3px 8px', borderRadius: 5, fontSize: 11, cursor: 'pointer', flexShrink: 0,
  border: `1px solid ${danger ? 'rgba(232,64,64,0.4)' : 'var(--border)'}`,
  background: 'transparent',
  color: danger ? 'var(--down)' : 'var(--muted)',
})
