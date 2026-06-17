import { useMemo } from 'react'

const parse = (d) => Date.parse(d.replace(/\./g, '-'))
const DAY = 86400000
const RANGES = { 일: DAY, 주: 7 * DAY, 월: 30 * DAY, 전체: Infinity }

const TH = {
  textAlign: 'left',
  fontSize: 11,
  fontWeight: 600,
  color: 'var(--muted)',
  textTransform: 'uppercase',
  letterSpacing: '0.06em',
  padding: '12px 10px',
  borderBottom: '1px solid var(--border)',
}
const TD = { fontSize: 14, padding: '13px 10px' }

export default function TransactionTable({ transactions, filter, setFilter, search, setSearch, onAdd, onOpenMemo, onEdit }) {
  const rows = useMemo(() => {
    const all = transactions
    const maxTs = all.length ? Math.max(...all.map((t) => parse(t.date))) : 0
    const range = RANGES[filter]
    const q = search.trim().toLowerCase()

    // 첫 진입 / 전량 매도: 종목별 최초 매수 / 최종 매도
    const byTicker = {}
    all.forEach((t) => {
      ;(byTicker[t.ticker] = byTicker[t.ticker] || []).push(t)
    })
    const tagFor = (t) => {
      const grp = byTicker[t.ticker].slice().sort((a, b) => parse(a.date) - parse(b.date) || a.id - b.id)
      if (t === grp[0] && t.side === 'BUY') return '첫 진입'
      // 마지막 거래가 SELL이고, 전체 누적 수량이 0이 될 때만 전량 매도
      if (t.side === 'SELL' && t === grp[grp.length - 1]) {
        const remaining = grp.reduce(
          (s, tx) => (tx.side === 'BUY' ? s + parseFloat(tx.qty) : s - parseFloat(tx.qty)),
          0
        )
        if (remaining <= 0) return '전량 매도'
      }
      return null
    }

    return all
      .filter((t) => (range === Infinity ? true : maxTs - parse(t.date) < range))
      .filter((t) => !q || (t.ticker + ' ' + t.name).toLowerCase().includes(q))
      .map((t) => ({ ...t, tag: tagFor(t) }))
  }, [transactions, filter, search])

  const pill = (active) => ({
    padding: '6px 15px',
    borderRadius: 999,
    cursor: 'pointer',
    fontSize: 13,
    fontWeight: 600,
    whiteSpace: 'nowrap',
    background: active ? 'var(--accent)' : 'transparent',
    color: active ? '#fff' : 'var(--muted)',
    border: active ? '1px solid var(--accent)' : '1px solid var(--border)',
  })

  const badgeStyle = (side) => ({
    display: 'inline-block',
    width: 46,
    padding: '3px 0',
    textAlign: 'center',
    boxSizing: 'border-box',
    borderRadius: 5,
    fontSize: 11,
    fontWeight: 700,
    letterSpacing: '0.04em',
    background: side === 'BUY' ? 'var(--up)' : 'var(--down)',
    color: side === 'BUY' ? '#062e22' : '#fff',
  })

  const tagStyle = (tag) => ({
    display: 'inline-block',
    width: 62,
    padding: '3px 0',
    textAlign: 'center',
    boxSizing: 'border-box',
    borderRadius: 5,
    fontSize: 11,
    fontWeight: 600,
    whiteSpace: 'nowrap',
    background: 'transparent',
    border: tag === '첫 진입' ? '1px solid var(--accent)' : '1px solid var(--border)',
    color: tag === '첫 진입' ? 'var(--accent)' : 'var(--muted)',
  })

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
      {/* 필터 바 */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 16,
          padding: '14px 22px',
          borderBottom: '1px solid var(--border)',
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', gap: 6 }}>
          {['일', '주', '월', '전체'].map((f) => (
            <button key={f} style={pill(filter === f)} onClick={() => setFilter(f)}>
              {f}
            </button>
          ))}
        </div>

        <div style={{ position: 'relative', flex: 1, maxWidth: 340, display: 'flex', alignItems: 'center' }}>
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            style={{ position: 'absolute', left: 11, color: 'var(--muted)', pointerEvents: 'none' }}
          >
            <circle cx="11" cy="11" r="7" />
            <line x1="21" y1="21" x2="16.5" y2="16.5" />
          </svg>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="종목 검색..."
            style={{
              width: '100%',
              background: 'var(--panel)',
              border: '1px solid var(--border)',
              borderRadius: 8,
              padding: '9px 12px 9px 32px',
              color: 'var(--text)',
              fontSize: 14,
              outline: 'none',
            }}
          />
        </div>

        <div style={{ flex: 1, display: 'flex', justifyContent: 'flex-end' }}>
          <button
            onClick={onAdd}
            style={{
              background: 'var(--accent)',
              color: '#fff',
              border: 'none',
              borderRadius: 8,
              padding: '9px 16px',
              fontSize: 14,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            + 거래 추가
          </button>
        </div>
      </div>

      {/* 테이블 */}
      <div style={{ overflow: 'auto', flex: 1, minHeight: 0, padding: '4px 22px 22px' }}>
        <table
          style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed', fontVariantNumeric: 'tabular-nums' }}
        >
          <colgroup>
            <col style={{ width: 104 }} />
            <col style={{ width: 182 }} />
            <col style={{ width: 158 }} />
            <col style={{ width: 84 }} />
            <col style={{ width: 116 }} />
            <col style={{ width: 128 }} />
            <col />
            <col style={{ width: 52 }} />
          </colgroup>
          <thead>
            <tr style={{ position: 'sticky', top: 0, background: 'var(--bg)' }}>
              <th style={TH}>날짜</th>
              <th style={TH}>종목</th>
              <th style={TH}>구분</th>
              <th style={{ ...TH, textAlign: 'right' }}>수량</th>
              <th style={{ ...TH, textAlign: 'right' }}>단가</th>
              <th style={{ ...TH, textAlign: 'right' }}>총액</th>
              <th style={TH}>메모 (거래일지)</th>
              <th style={TH} />
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} style={{ borderBottom: '1px solid var(--border)' }}>
                <td style={{ ...TD, fontSize: 13, color: 'var(--muted)' }}>{r.date}</td>
                <td style={{ padding: '13px 10px' }}>
                  <div style={{ fontSize: 14, fontWeight: 700 }}>{r.ticker}</div>
                  <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>{r.name}</div>
                </td>
                <td style={{ padding: '13px 10px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                    <span style={badgeStyle(r.side)}>{r.side}</span>
                    {r.tag && <span style={tagStyle(r.tag)}>{r.tag}</span>}
                  </div>
                </td>
                <td style={{ ...TD, textAlign: 'right' }}>{r.qty}</td>
                <td style={{ ...TD, textAlign: 'right', color: 'var(--muted)' }}>{r.price}</td>
                <td style={{ ...TD, textAlign: 'right', fontWeight: 600 }}>{r.total}</td>
                <td
                  onClick={() => onOpenMemo(r.memo)}
                  title={r.memo}
                  style={{
                    ...TD,
                    fontSize: 13,
                    fontStyle: 'italic',
                    color: 'var(--muted)',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    cursor: 'pointer',
                  }}
                >
                  {r.memo}
                </td>
                <td style={{ ...TD, padding: '13px 6px' }}>
                  <button
                    onClick={() => onEdit(r.id)}
                    style={{
                      background: 'transparent',
                      border: '1px solid var(--border)',
                      color: 'var(--muted)',
                      borderRadius: 5,
                      padding: '3px 7px',
                      fontSize: 11,
                      fontWeight: 600,
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    수정
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && (
          <div style={{ textAlign: 'center', color: 'var(--muted)', fontSize: 14, padding: '48px 0' }}>
            해당 조건의 거래 내역이 없습니다.
          </div>
        )}
      </div>
    </div>
  )
}
