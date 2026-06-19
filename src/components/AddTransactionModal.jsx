import { useState, useEffect, useRef } from 'react'

// 입력 중 콤마 표시용: raw 숫자 문자열 → 화면 표시값
function fmtInput(raw, currency) {
  if (!raw) return ''
  const parts = raw.split('.')
  const intPart = parseInt(parts[0] || '0', 10)
  if (isNaN(intPart)) return raw
  const locale = currency === 'KRW' ? 'ko-KR' : 'en-US'
  const formatted = intPart.toLocaleString(locale)
  return parts.length > 1 ? `${formatted}.${parts[1]}` : formatted
}

const inputStyle = {
  width: '100%',
  background: 'var(--bg)',
  border: '1px solid var(--border)',
  borderRadius: 8,
  padding: '10px 12px',
  color: 'var(--text)',
  fontSize: 14,
  outline: 'none',
}
const labelStyle = { fontSize: 12, color: 'var(--muted)', marginBottom: 7, display: 'block' }

export default function AddTransactionModal({ onClose, onSave, initialForm, transactionId, initialData }) {
  const isEditMode = !!transactionId
  const [form, setForm] = useState({
    ticker: initialData?.ticker ?? initialForm?.ticker ?? '',
    name: initialData?.name ?? initialForm?.name ?? '',
    currency: initialData?.currency ?? initialForm?.currency ?? 'KRW',
    side: initialData?.side ?? initialForm?.side ?? 'BUY',
    date: initialData?.date ?? new Date().toISOString().slice(0, 10),
    qty: initialData?.qty?.toString() ?? '',
    price: initialData?.price?.toString() ?? '',
    memo: initialData?.memo ?? '',
    account_id: initialData?.account_id?.toString() ?? '',
  })
  const [suggestions, setSuggestions] = useState([])
  const [showDrop, setShowDrop] = useState(false)
  const [holdings, setHoldings] = useState([]) // SELL 시 보유 종목 캐시
  const [accounts, setAccounts] = useState([]) // 계좌 목록
  const [saveError, setSaveError] = useState('')
  const [saving, setSaving] = useState(false)
  const [qtyWarning, setQtyWarning] = useState(false)
  const dropRef = useRef(null)
  const justSelected = useRef(false) // 항목 선택 직후 useEffect 재실행 방지

  const set = (patch) => setForm((f) => ({ ...f, ...patch }))

  // 계좌 목록 fetch (최초 1회)
  useEffect(() => {
    fetch('/api/accounts')
      .then((r) => r.json())
      .then(setAccounts)
      .catch(() => setAccounts([]))
  }, [])

  // SELL로 전환 시 보유 종목 fetch (한 번만)
  useEffect(() => {
    if (form.side !== 'SELL') return
    fetch('/api/holdings')
      .then((r) => r.json())
      .then(setHoldings)
      .catch(() => setHoldings([]))
  }, [form.side])

  // ticker 입력 시 자동완성
  useEffect(() => {
    if (justSelected.current) { justSelected.current = false; return }
    const q = form.ticker.trim()
    if (!q) { setSuggestions([]); setShowDrop(false); return }

    if (form.side === 'SELL') {
      // 보유 종목에서 로컬 필터링
      const filtered = holdings.filter(
        (h) => h.ticker.toUpperCase().startsWith(q.toUpperCase()) || h.name.includes(q)
      )
      setSuggestions(filtered.map((h) => ({ ticker: h.ticker, name: h.name, currency: h.currency, qty: h.qty })))
      setShowDrop(filtered.length > 0)
      return
    }

    // BUY — ticker_master 검색
    const id = setTimeout(async () => {
      try {
        const res = await fetch(`/api/ticker-master/search?q=${encodeURIComponent(q)}`)
        const data = await res.json()
        setSuggestions(data)
        setShowDrop(data.length > 0)
      } catch {
        setSuggestions([])
      }
    }, 150) // 150ms 디바운스

    return () => clearTimeout(id)
  }, [form.ticker, form.side, holdings])

  // 드롭다운 외부 클릭 시 닫기
  useEffect(() => {
    const handler = (e) => {
      if (dropRef.current && !dropRef.current.contains(e.target)) setShowDrop(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  // SELL 모드에서 선택된 종목의 보유 수량 (수정 모드에서는 백엔드가 검증)
  const maxQty = !isEditMode && form.side === 'SELL'
    ? (holdings.find((h) => h.ticker === form.ticker)?.qty ?? null)
    : null

  const handlePriceChange = (val) => {
    // 콤마 제거 후 숫자+소수점만 허용
    const stripped = val.replace(/,/g, '')
    if (stripped !== '' && !/^\d*\.?\d*$/.test(stripped)) return
    set({ price: stripped })
  }

  const handleQtyChange = (val) => {
    const num = parseFloat(val)
    if (form.side === 'SELL' && maxQty !== null && !isNaN(num) && num > maxQty) {
      setQtyWarning(true)
      set({ qty: String(maxQty) })
    } else {
      setQtyWarning(false)
      set({ qty: val })
    }
  }

  const selectSuggestion = (item) => {
    justSelected.current = true
    setQtyWarning(false)
    set({
      ticker: item.ticker,
      name: item.name,
      currency: item.currency,
    })
    setSuggestions([])
    setShowDrop(false)
  }

  const curBtn = (active) => ({
    padding: '6px 12px',
    borderRadius: 6,
    border: 'none',
    cursor: 'pointer',
    fontSize: 12,
    fontWeight: 600,
    background: active ? 'var(--accent)' : 'transparent',
    color: active ? '#fff' : 'var(--muted)',
  })
  const sideBtn = (side) => {
    const sel = form.side === side
    const isBuy = side === 'BUY'
    return {
      flex: 1,
      padding: 10,
      borderRadius: 8,
      cursor: 'pointer',
      fontSize: 14,
      fontWeight: 700,
      background: sel ? (isBuy ? 'var(--up)' : 'var(--down)') : 'transparent',
      color: sel ? (isBuy ? '#062e22' : '#fff') : 'var(--muted)',
      border: sel ? `1px solid ${isBuy ? 'var(--up)' : 'var(--down)'}` : '1px solid var(--border)',
    }
  }

  const handleSave = async () => {
    const qty = parseFloat(form.qty) || 0
    const price = parseFloat(form.price) || 0
    if (!form.ticker || qty <= 0 || price <= 0) {
      setSaveError('티커, 수량, 단가를 모두 입력해주세요.')
      return
    }
    setSaving(true)
    setSaveError('')
    try {
      const url = isEditMode ? `/api/transactions/${transactionId}` : '/api/transactions'
      const res = await fetch(url, {
        method: isEditMode ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date: form.date,
          ticker: form.ticker,
          name: form.name || (form.currency === 'KRW' ? '직접 입력' : 'Manual entry'),
          side: form.side,
          qty,
          price,
          currency: form.currency,
          total: qty * price,
          memo: form.memo || '',
          account_id: form.account_id ? parseInt(form.account_id) : null,
        }),
      })
      if (!res.ok) {
        const err = await res.json()
        setSaveError(err.detail || '저장 실패')
        return
      }
      onSave() // App에서 holdings + transactions 재로드
    } catch {
      setSaveError('네트워크 오류가 발생했습니다.')
    } finally {
      setSaving(false)
    }
  }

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
          width: 460,
          maxWidth: '92vw',
          background: 'var(--panel2)',
          border: '1px solid var(--border)',
          borderRadius: 16,
          padding: 26,
          boxShadow: '0 24px 70px rgba(0,0,0,0.55)',
        }}
      >
        <div style={{ fontSize: 19, fontWeight: 700, marginBottom: 22 }}>{isEditMode ? '거래 수정' : '거래 추가'}</div>

        {/* 종목 티커 + 자동완성 */}
        <div style={{ marginBottom: 16 }}>
          <label style={labelStyle}>종목 티커</label>
          <div style={{ display: 'flex', gap: 10 }}>
            {/* 검색 입력 + 드롭다운 */}
            <div ref={dropRef} style={{ position: 'relative', flex: 1 }}>
              <input
                value={form.ticker}
                onChange={(e) => set({ ticker: e.target.value.toUpperCase(), name: '' })}
                onFocus={() => suggestions.length > 0 && setShowDrop(true)}
                placeholder="AAPL, 005930"
                style={inputStyle}
                autoComplete="off"
              />
              {showDrop && (
                <div
                  style={{
                    position: 'absolute',
                    top: 'calc(100% + 4px)',
                    left: 0,
                    right: 0,
                    background: 'var(--panel)',
                    border: '1px solid var(--border)',
                    borderRadius: 8,
                    boxShadow: '0 8px 24px rgba(0,0,0,0.4)',
                    zIndex: 10,
                    maxHeight: 216, // 6개 × 36px
                    overflowY: 'auto',
                  }}
                >
                  {suggestions.map((item) => (
                    <div
                      key={item.ticker}
                      onMouseDown={() => selectSuggestion(item)} // onMouseDown: blur보다 먼저 실행
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '8px 12px',
                        cursor: 'pointer',
                        borderBottom: '1px solid var(--border)',
                        gap: 8,
                      }}
                      onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--panel2)')}
                      onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                    >
                      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, minWidth: 0 }}>
                        <span style={{ fontSize: 13, fontWeight: 700, flexShrink: 0 }}>{item.ticker}</span>
                        <span
                          style={{
                            fontSize: 12,
                            color: 'var(--muted)',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {item.name}
                        </span>
                      </div>
                      <span
                        style={{
                          fontSize: 11,
                          color: 'var(--muted)',
                          flexShrink: 0,
                          border: '1px solid var(--border)',
                          borderRadius: 4,
                          padding: '1px 5px',
                        }}
                      >
                        {item.qty != null ? `${item.qty}주 보유` : item.market}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* KRW / USD 토글 */}
            <div
              style={{
                display: 'flex',
                gap: 4,
                background: 'var(--bg)',
                border: '1px solid var(--border)',
                borderRadius: 8,
                padding: 3,
              }}
            >
              <button style={curBtn(form.currency === 'KRW')} onClick={() => set({ currency: 'KRW' })}>
                KRW
              </button>
              <button style={curBtn(form.currency === 'USD')} onClick={() => set({ currency: 'USD' })}>
                USD
              </button>
            </div>
          </div>

          {/* 선택된 종목명 표시 */}
          {form.name && (
            <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 6, paddingLeft: 2 }}>
              {form.name}
            </div>
          )}
        </div>

        <div style={{ marginBottom: 16 }}>
          <label style={labelStyle}>구분</label>
          <div style={{ display: 'flex', gap: 10 }}>
            <button style={sideBtn('BUY')} onClick={() => { set({ side: 'BUY', ...(isEditMode ? {} : { ticker: '', name: '' }) }); setQtyWarning(false) }}>
              BUY
            </button>
            <button style={sideBtn('SELL')} onClick={() => { set({ side: 'SELL', ...(isEditMode ? {} : { ticker: '', name: '' }) }); setQtyWarning(false) }}>
              SELL
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 14, marginBottom: 16 }}>
          <div style={{ flex: 1 }}>
            <label style={labelStyle}>날짜</label>
            <input type="date" value={form.date} onChange={(e) => set({ date: e.target.value })} style={inputStyle} />
          </div>
          <div style={{ flex: 1 }}>
            <label style={labelStyle}>수량</label>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              background: 'var(--bg)',
              border: `1px solid ${qtyWarning ? 'var(--down)' : 'var(--border)'}`,
              borderRadius: 8,
              overflow: 'hidden',
            }}>
              <button
                type="button"
                onClick={() => handleQtyChange(String(Math.max(0, (parseFloat(form.qty) || 0) - 1)))}
                style={{
                  width: 36, flexShrink: 0, background: 'transparent',
                  border: 'none', borderRight: '1px solid var(--border)',
                  color: 'var(--muted)', fontSize: 18, cursor: 'pointer',
                  padding: '10px 0', lineHeight: 1,
                }}
              >−</button>
              <input
                type="number"
                value={form.qty}
                onChange={(e) => handleQtyChange(e.target.value)}
                placeholder="0"
                style={{
                  flex: 1, background: 'transparent', border: 'none',
                  padding: '10px 8px', color: 'var(--text)', fontSize: 14,
                  outline: 'none', textAlign: 'center',
                }}
              />
              <button
                type="button"
                onClick={() => handleQtyChange(String((parseFloat(form.qty) || 0) + 1))}
                style={{
                  width: 36, flexShrink: 0, background: 'transparent',
                  border: 'none', borderLeft: '1px solid var(--border)',
                  color: 'var(--muted)', fontSize: 18, cursor: 'pointer',
                  padding: '10px 0', lineHeight: 1,
                }}
              >+</button>
            </div>
            {qtyWarning && (
              <div style={{ fontSize: 12, color: 'var(--down)', marginTop: 5 }}>
                보유 수량 이상을 판매할 수 없어요. ({maxQty}주로 조정됨)
              </div>
            )}
          </div>
        </div>

        <div style={{ marginBottom: 16 }}>
          <label style={labelStyle}>단가</label>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              background: 'var(--bg)',
              border: '1px solid var(--border)',
              borderRadius: 8,
              padding: '0 12px',
            }}
          >
            <span style={{ color: 'var(--muted)', fontSize: 14, marginRight: 8 }}>
              {form.currency === 'KRW' ? '₩' : '$'}
            </span>
            <input
              type="text"
              inputMode="decimal"
              value={fmtInput(form.price, form.currency)}
              onChange={(e) => handlePriceChange(e.target.value)}
              placeholder="0"
              style={{ flex: 1, background: 'transparent', border: 'none', padding: '10px 0', color: 'var(--text)', fontSize: 14, outline: 'none' }}
            />
          </div>
        </div>

        {accounts.length > 0 && (
          <div style={{ marginBottom: 16 }}>
            <label style={labelStyle}>계좌 (선택)</label>
            <select
              value={form.account_id}
              onChange={(e) => set({ account_id: e.target.value })}
              style={{ ...inputStyle, cursor: 'pointer' }}
            >
              <option value="">계좌 선택 안함</option>
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>{acc.name}</option>
              ))}
            </select>
          </div>
        )}

        <div style={{ marginBottom: 22 }}>
          <label style={labelStyle}>메모 (거래일지)</label>
          <textarea
            value={form.memo}
            onChange={(e) => set({ memo: e.target.value })}
            placeholder="매수/매도 이유, 시장 상황, 전략 등..."
            style={{ ...inputStyle, height: 74, resize: 'none', lineHeight: 1.5 }}
          />
        </div>

        {saveError && (
          <div style={{ fontSize: 13, color: 'var(--down)', marginBottom: 12 }}>{saveError}</div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <button
            onClick={onClose}
            style={{
              background: 'transparent',
              border: '1px solid var(--border)',
              color: 'var(--text)',
              borderRadius: 8,
              padding: '10px 18px',
              fontSize: 14,
              fontWeight: 600,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            취소
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            style={{
              background: 'var(--accent)',
              border: 'none',
              color: '#fff',
              borderRadius: 8,
              padding: '10px 22px',
              fontSize: 14,
              fontWeight: 600,
              cursor: saving ? 'not-allowed' : 'pointer',
              opacity: saving ? 0.6 : 1,
              whiteSpace: 'nowrap',
            }}
          >
            {saving ? '저장 중...' : isEditMode ? '수정 저장' : '저장'}
          </button>
        </div>
      </div>
    </div>
  )
}
