import { useEffect, useRef, useState } from 'react'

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

export default function Heatmap({ holdings }) {
  const ref = useRef(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [hovered, setHovered] = useState(null)
  const [tip, setTip] = useState({ x: 0, y: 0 })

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
        <div style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 600, letterSpacing: '0.02em' }}>
          히트맵 · 평균단가 대비 수익률 (박스 크기 = 평가 비중)
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 11, color: 'var(--muted)' }}>-5%</span>
          <div style={{ display: 'flex', borderRadius: 3, overflow: 'hidden' }}>
            {LEGEND.map((c) => (
              <div key={c} style={{ width: 14, height: 10, background: c }} />
            ))}
          </div>
          <span style={{ fontSize: 11, color: 'var(--muted)' }}>+5%</span>
        </div>
      </div>

      <div ref={ref} style={{ position: 'relative', flex: 1, minHeight: 0, borderRadius: 6, overflow: 'visible' }}>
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
              <div style={{ fontWeight: 700, fontSize: tFs, lineHeight: 1.05 }}>{r.ticker}</div>
              {med && <div style={{ fontSize: sFs, opacity: 0.92 }}>{r.price}</div>}
              {med && (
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
}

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
      <Row label="수익률" val={(up ? '+' : '') + h.ret.toFixed(2) + '%'} color={up ? 'var(--up)' : 'var(--down)'} />
      <Row label="평균매수가" val={h.avg} />
      <Row label="현재가" val={h.price} />
      <Row label="수량" val={h.qty} />
      <Row label="평가금액" val={h.valLabel} />
    </div>
  )
}
