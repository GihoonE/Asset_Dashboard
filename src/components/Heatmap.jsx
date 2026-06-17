import { memo, useEffect, useRef, useState } from 'react'
import { SleepingDog } from './SleepingDog'

const SYNC_INTERVAL = 15
const MANUAL_COOLDOWN = 5

// 수익률(%) → 색상
function heatColor(r) {
  if (r <= -5) return '#8b0000'
  if (r <= -2) return '#e84040'
  if (r < -0.5) return '#f08080'
  if (r <= 0.5) return '#888888'
  if (r < 2) return '#90ee90'
  if (r < 5) return '#00c087'
  return '#006400'
}

function cellText(bg) {
  return bg === '#f08080' || bg === '#90ee90' ? '#13130f' : '#ffffff'
}

// Squarified treemap (Bruls et al.) — 비중에 비례한 박스 배치
function treemap(items, X, Y, W, H) {
  const out = []
  const total = items.reduce((s, d) => s + d.value, 0) || 1
  const scaled = items.map((d) => ({ d, area: (d.value / total) * (W * H) }))
  let x = X,
    y = Y,
    w = W,
    h = H
  const rowSum = (r) => r.reduce((s, n) => s + n.area, 0)
  const worst = (r, len) => {
    const s = rowSum(r)
    if (s === 0) return Infinity
    const a = r.map((n) => n.area)
    const mx = Math.max(...a),
      mn = Math.min(...a)
    const l2 = len * len,
      s2 = s * s
    return Math.max((l2 * mx) / s2, s2 / (l2 * mn))
  }
  const layout = (r) => {
    const s = rowSum(r)
    if (w >= h) {
      const rw = s / h
      let cy = y
      for (const n of r) {
        const rh = n.area / (rw || 1)
        out.push({ ...n.d, x, y: cy, w: rw, h: rh })
        cy += rh
      }
      x += rw
      w -= rw
    } else {
      const rh = s / w
      let cx = x
      for (const n of r) {
        const rwi = n.area / (rh || 1)
        out.push({ ...n.d, x: cx, y, w: rwi, h: rh })
        cx += rwi
      }
      y += rh
      h -= rh
    }
  }
  let row = []
  const rem = scaled.slice()
  while (rem.length) {
    const n = rem[0]
    const len = Math.min(w, h)
    if (row.length === 0) {
      row.push(n)
      rem.shift()
    } else if (worst([...row, n], len) <= worst(row, len)) {
      row.push(n)
      rem.shift()
    } else {
      layout(row)
      row = []
    }
  }
  if (row.length) layout(row)
  return out
}

const LEGEND = ['#8b0000', '#e84040', '#f08080', '#888888', '#90ee90', '#00c087', '#006400']

export default memo(function Heatmap({ holdings, onSync, syncError, onAdd }) {
  const ref = useRef(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [hovered, setHovered] = useState(null)
  const [tip, setTip] = useState({ x: 0, y: 0 })
  const [countdown, setCountdown] = useState(SYNC_INTERVAL)
  const [cooldown, setCooldown] = useState(0)

  // 탭 진입(마운트) 시 즉시 동기화
  useEffect(() => {
    onSync()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // 1s tick: 자동 동기화 카운트다운 + 수동 쿨다운 동시 처리
  useEffect(() => {
    const tick = setInterval(() => {
      setCooldown((c) => Math.max(0, c - 1))
      setCountdown((prev) => {
        const next = prev - 1
        if (next <= 0) {
          onSync()
          return SYNC_INTERVAL
        }
        return next
      })
    }, 1000)
    return () => clearInterval(tick)
  }, [onSync])

  const handleManualSync = () => {
    if (cooldown > 0) return
    onSync()
    setCountdown(SYNC_INTERVAL)
    setCooldown(MANUAL_COOLDOWN)
  }

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() => {
      setSize({ w: el.clientWidth, h: el.clientHeight })
    })
    ro.observe(el)
    setSize({ w: el.clientWidth, h: el.clientHeight })
    return () => ro.disconnect()
  }, [])

  const data = [...holdings].sort((a, b) => b.valKRW - a.valKRW).map((h) => ({ ...h, value: h.valKRW }))
  const rects = size.w && size.h ? treemap(data, 0, 0, size.w, size.h) : []
  const gap = 2

  return (
    <div
      style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        minHeight: 0,
        background: 'var(--panel)',
        border: '1px solid var(--border)',
        borderRadius: 12,
        padding: 10,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '2px 6px 10px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 600, letterSpacing: '0.02em' }}>
            히트맵 · 평균단가 대비 수익률 (박스 크기 = 평가 비중)
          </div>
          {syncError && (
            <div style={{ fontSize: 11, color: 'var(--down)', display: 'flex', alignItems: 'center', gap: 4 }}>
              <svg width="11" height="11" viewBox="0 0 20 20" fill="currentColor">
                <path d="M10 2a8 8 0 1 0 0 16A8 8 0 0 0 10 2zm0 4a1 1 0 0 1 1 1v4a1 1 0 1 1-2 0V7a1 1 0 0 1 1-1zm0 8a1 1 0 1 1 0-2 1 1 0 0 1 0 2z"/>
              </svg>
              {syncError.msg}
            </div>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8}}>
          <span style={{ fontSize: 11, color: 'var(--muted)' }}>-5%</span>
          <div style={{ display: 'flex', borderRadius: 3, overflow: 'hidden' }}>
            {LEGEND.map((c) => (
              <div key={c} style={{ width: 14, height: 10, background: c }} />
            ))}
          </div>
          <span style={{ fontSize: 11, color: 'var(--muted)' }}>+5%</span>

          <div style={{ width: 1, height: 12, background: 'var(--border)', margin: '0 4px' }} />

          <span
            style={{
              fontSize: 11,
              color: 'var(--muted)',
              fontVariantNumeric: 'tabular-nums',
              minWidth: 22,
              textAlign: 'right',
            }}
          >
            {countdown}s
          </span>
          <button
            onClick={handleManualSync}
            disabled={cooldown > 0}
            title={cooldown > 0 ? `${cooldown}초 후 재시도` : '즉시 동기화'}
            style={{
              background: 'transparent',
              border: 'none',
              cursor: cooldown > 0 ? 'not-allowed' : 'pointer',
              padding: '2px 4px 4px 2px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--muted)',
              lineHeight: 1,
              overflow: 'visible',
              opacity: cooldown > 0 ? 0.35 : 1,
              minWidth: 17,
              fontSize: 11,
              fontVariantNumeric: 'tabular-nums',
              transition: 'opacity .2s',
            }}
          >
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: 15,
                height: 15,
                fontSize: 11,
                fontWeight: 700,
                lineHeight: 1,
              }}
            >
              {cooldown > 0 ? (
                cooldown
              ) : (
                <svg
                  width="15"
                  height="15"
                  viewBox="-2 -2 25 25"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M1 4v6h6" />
                  <path d="M3.51 15a9 9 0 1 0 .49-4.98" />
                </svg>
              )}
            </span>
          </button>
        </div>
      </div>

      <div ref={ref} style={{ position: 'relative', flex: 1, minHeight: 0, borderRadius: 6, overflow: 'visible' }}>
        {holdings.length === 0 ? (
          <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12 }}>
            <SleepingDog />
            <div style={{ textAlign: 'center', marginTop: -8 }}>
              <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--text)', marginBottom: 4 }}>지금은 푹 쉬는 중</div>
              <div style={{ fontSize: 13, color: 'var(--muted)' }}>보유 중인 종목이 없어요 · 첫 거래를 추가해보세요</div>
            </div>
            <button
              onClick={onAdd}
              style={{
                background: 'var(--accent)',
                border: 'none',
                borderRadius: 8,
                color: '#fff',
                fontSize: 13,
                fontWeight: 600,
                padding: '8px 20px',
                cursor: 'pointer',
                letterSpacing: '0.01em',
              }}
            >
              + 거래 추가
            </button>
          </div>
        ) : null}
        {rects.map((r, i) => {
          const bg = heatColor(r.ret)
          const txt = cellText(bg)
          const w = Math.max(0, r.w - gap)
          const h = Math.max(0, r.h - gap)
          const minD = Math.min(w, h)
          const med = w > 58 && h > 44
          const big = w > 116 && h > 78
          const tFs = Math.max(11, Math.min(24, minD / 3.8))
          const sFs = Math.max(10, tFs * 0.6)
          const hv = hovered && hovered.ticker === r.ticker
          return (
            <div
              key={r.ticker}
              onMouseEnter={(e) => {
                setHovered(r)
                setTip({ x: e.clientX, y: e.clientY })
              }}
              onMouseMove={(e) => setTip({ x: e.clientX, y: e.clientY })}
              onMouseLeave={() => setHovered(null)}
              style={{
                position: 'absolute',
                left: r.x,
                top: r.y,
                width: w,
                height: h,
                background: bg,
                border: hv ? '1px solid rgba(255,255,255,0.55)' : '1px solid rgba(255,255,255,0.12)',
                borderRadius: hv ? 4 : 2,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 1,
                overflow: 'hidden',
                cursor: 'pointer',
                color: txt,
                padding: 4,
                textAlign: 'center',
                userSelect: 'none',
                zIndex: hv ? 30 : 1,
                transform: hv ? 'scale(1.035)' : 'scale(1)',
                filter: hv ? 'brightness(1.14) saturate(1.08)' : 'none',
                boxShadow: hv
                  ? '0 10px 30px rgba(0,0,0,0.6), 0 0 0 1px rgba(255,255,255,0.25) inset'
                  : 'none',
                transition: 'transform .14s ease, box-shadow .14s ease, filter .14s ease, border-color .14s ease',
              }}
            >
              <div style={{ fontWeight: 700, fontSize: tFs, lineHeight: 1.05 }}>
                {/* /Regex rule/ */}
                {/* ^: 시작 */}
                {/* \d: 숫자 */}
                {/* +: 1회 이상 반복 */}
                {/* $: 끝 */}
                {/* KRX ETF는 0131V0 같이 숫자 외 문자가 포함될 수 있어 currency로 판별 */}
                {r.currency === 'KRW' ? (r.name.length > 10 ? r.name.slice(0, 6) + '…' : r.name) : r.ticker}
              </div>
              {med && <div style={{ fontSize: sFs, opacity: 0.92 }}>{r.price}</div>}
              {med && !r.isCash && (
                <div style={{ fontSize: sFs, fontWeight: 600 }}>
                  {(r.ret >= 0 ? '+' : '') + r.ret.toFixed(2)}%
                </div>
              )}
              {big && (
                <div style={{ fontSize: Math.max(9, tFs * 0.46), opacity: 0.78, marginTop: 2 }}>
                  {r.valLabel}
                </div>
              )}
            </div>
          )
        })}
      </div>

      {hovered && <Tooltip h={hovered} tip={tip} />}
    </div>
  )
})

function Tooltip({ h, tip }) {
  let x = tip.x + 16
  let y = tip.y + 16
  if (typeof window !== 'undefined') {
    if (x > window.innerWidth - 220) x = tip.x - 220
    if (y > window.innerHeight - 160) y = tip.y - 160
  }
  const up = h.ret >= 0
  const Row = ({ label, val, color }) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 24, fontSize: 12, padding: '2px 0' }}>
      <span style={{ color: 'var(--muted)' }}>{label}</span>
      <span style={{ fontWeight: 600, color: color || 'var(--text)' }}>{val}</span>
    </div>
  )
  return (
    <div
      style={{
        position: 'fixed',
        left: x,
        top: y,
        zIndex: 50,
        background: 'var(--panel2)',
        border: '1px solid var(--border)',
        borderRadius: 10,
        padding: '12px 14px',
        minWidth: 200,
        boxShadow: '0 10px 40px rgba(0,0,0,0.5)',
        pointerEvents: 'none',
        color: 'var(--text)',
        fontVariantNumeric: 'tabular-nums',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 8 }}>
        <span style={{ fontWeight: 700, fontSize: 15 }}>{h.ticker}</span>
        <span style={{ fontSize: 12, color: 'var(--muted)' }}>{h.name}</span>
      </div>
      {h.isCash ? (
        <Row label="현금 잔고" val={h.price} />
      ) : (
        <>
          <Row label="수익률" val={(up ? '+' : '') + h.ret.toFixed(2) + '%'} color={up ? 'var(--up)' : 'var(--down)'} />
          <Row label="평균매수가" val={h.avg} />
          <Row label="현재가" val={h.price} />
          <Row label="수량" val={h.qty} />
          <Row label="평가금액" val={h.valLabel} />
        </>
      )}
    </div>
  )
}
