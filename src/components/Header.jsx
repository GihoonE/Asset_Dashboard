import { memo } from 'react'

const INVEST_TABS = [
  { key: 'portfolio', label: '포트폴리오' },
  { key: 'holdings', label: '보유종목' },
  { key: 'history', label: '거래내역' },
  { key: 'realized', label: '실현손익' },
  { key: 'accounts', label: '자산목록' },
]

const BUDGET_TABS = [
  { key: 'assets', label: '자산현황' },
  { key: 'expenses', label: '거래내역' },
  { key: 'trends', label: '월별·연도별 추이' },
]

export default memo(function Header({ section, tab, dark, onSection, onTab, onToggleTheme, onOpenSettings }) {
  const tabs = section === 'invest' ? INVEST_TABS : BUDGET_TABS

  const sectionBtnStyle = (active) => ({
    padding: '4px 12px',
    borderRadius: 6,
    border: 'none',
    background: active ? 'var(--accent)' : 'transparent',
    color: active ? '#fff' : 'var(--muted)',
    fontSize: 12,
    fontWeight: 600,
    cursor: 'pointer',
    transition: 'background .15s, color .15s',
  })

  const tabStyle = (active) => ({
    padding: '7px 14px',
    borderRadius: 7,
    border: 'none',
    background: 'transparent',
    cursor: 'pointer',
    fontSize: 14,
    fontWeight: 600,
    whiteSpace: 'nowrap',
    color: active ? 'var(--text)' : 'var(--muted)',
    borderBottom: active ? '2px solid var(--accent)' : '2px solid transparent',
  })

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 22px',
        height: 54,
        flexShrink: 0,
        borderBottom: '1px solid var(--border)',
      }}
    >
      {/* 왼쪽: 로고 + 섹션 스위처 */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, flex: 1 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
          <button
            type="button"
            title="Toss API 설정"
            aria-label="Toss API 설정"
            onClick={onOpenSettings}
            style={{ width: 28, height: 28, display: 'grid', placeItems: 'center', padding: 0, borderRadius: 7, border: '1px solid var(--border)', background: 'var(--panel)', color: 'var(--muted)', cursor: 'pointer' }}
          >
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-2.12 2.12-.06-.06a1.7 1.7 0 0 0-1.88-.34 1.7 1.7 0 0 0-1.03 1.55V20.3h-3v-.09A1.7 1.7 0 0 0 10.68 18.66a1.7 1.7 0 0 0-1.88.34l-.06.06-2.12-2.12.06-.06A1.7 1.7 0 0 0 7.02 15a1.7 1.7 0 0 0-1.55-1.03H5.4v-3h.07A1.7 1.7 0 0 0 7.02 9.94a1.7 1.7 0 0 0-.34-1.88l-.06-.06 2.12-2.12.06.06a1.7 1.7 0 0 0 1.88.34 1.7 1.7 0 0 0 1.03-1.55V4.65h3v.08a1.7 1.7 0 0 0 1.03 1.55 1.7 1.7 0 0 0 1.88-.34l.06-.06L19.8 8l-.06.06a1.7 1.7 0 0 0-.34 1.88 1.7 1.7 0 0 0 1.55 1.03h.08v3h-.08A1.7 1.7 0 0 0 19.4 15Z" />
            </svg>
          </button>
          <span style={{ fontWeight: 700, fontSize: 16, letterSpacing: '-0.02em' }}>우상향</span>
        </div>
        <div
          style={{
            display: 'flex',
            background: 'var(--panel)',
            border: '1px solid var(--border)',
            borderRadius: 8,
            padding: 3,
            gap: 2,
          }}
        >
          <button style={sectionBtnStyle(section === 'invest')} onClick={() => onSection('invest')}>
            투자
          </button>
          <button style={sectionBtnStyle(section === 'budget')} onClick={() => onSection('budget')}>
            가계부
          </button>
        </div>
      </div>

      {/* 중앙: 섹션별 탭 */}
      <div style={{ display: 'flex', gap: 6, flex: 1, justifyContent: 'center' }}>
        {tabs.map(({ key, label }) => (
          <button key={key} style={tabStyle(tab === key)} onClick={() => onTab(key)}>
            {label}
          </button>
        ))}
      </div>

      {/* 오른쪽: 테마 토글 */}
      <div style={{ display: 'flex', flex: 1, justifyContent: 'flex-end', alignItems: 'center' }}>
        <button
          title="테마 전환"
          onClick={onToggleTheme}
          style={{
            position: 'relative',
            width: 48,
            height: 26,
            borderRadius: 999,
            border: '1px solid var(--border)',
            background: 'var(--panel)',
            cursor: 'pointer',
            padding: 0,
          }}
        >
          <span
            style={{
              position: 'absolute',
              top: 2,
              left: dark ? 2 : 24,
              width: 20,
              height: 20,
              borderRadius: '50%',
              background: dark ? 'var(--accent)' : '#f0b400',
              transition: 'left .2s, background .2s',
            }}
          />
        </button>
      </div>
    </div>
  )
})
