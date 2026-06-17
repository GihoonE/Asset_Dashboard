import { memo } from 'react'

export default memo(function Header({ tab, dark, onTab, onToggleTheme }) {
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
      <div style={{ display: 'flex', alignItems: 'center', gap: 9, flex: 1 }}>
        <div style={{ width: 10, height: 10, borderRadius: 2, background: 'var(--accent)' }} />
        <span style={{ fontWeight: 700, fontSize: 16, letterSpacing: '-0.02em' }}>우상향</span>
      </div>

      <div style={{ display: 'flex', gap: 6, flex: 1, justifyContent: 'center' }}>
        <button style={tabStyle(tab === 'portfolio')} onClick={() => onTab('portfolio')}>
          포트폴리오
        </button>
        <button style={tabStyle(tab === 'holdings')} onClick={() => onTab('holdings')}>
          보유 종목
        </button>
        <button style={tabStyle(tab === 'history')} onClick={() => onTab('history')}>
          거래내역
        </button>
        <button style={tabStyle(tab === 'accounts')} onClick={() => onTab('accounts')}>
          자산 목록
        </button>
      </div>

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
