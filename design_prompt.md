# Claude Design Prompts — Stock Portfolio App

---

## Page 1: Portfolio (포트폴리오)

Design a professional stock portfolio dashboard in dark mode, inspired by Bloomberg Terminal and Finviz. Desktop-only layout (1280px+).

**Header:**
A slim top navigation bar with a dark background (#0d0d0d). Left: app name "StockPort" in bold white. Center: two tab buttons — "포트폴리오" (active, underlined with #4a9eff) and "거래내역" (inactive, gray). Right: a small light/dark mode toggle icon.

**Summary Cards (4 cards in a horizontal row below the header):**
Each card has a dark panel background (#161616), subtle border (#2a2a2a), and rounded corners. Card content:
1. **원화 포지션** — label in small gray, large bold white value "₩12,340,000", below it "+3.2%  +₩384,000" in green (#00c087)
2. **달러 포지션** — large bold white value "$3,200.00", below it "-1.1%  -$35.20" in red (#e84040)
3. **총 평가 (₩)** — large bold white value "₩16,668,000", below it small gray text "환율 1,334원 적용"
4. **총 평가 ($)** — large bold white value "$12,740.00", below it small gray text "환율 1,334원 적용"

**Heatmap (Finviz-style Treemap — main section, takes up ~65% of the viewport height):**
A full-width treemap where each rectangle represents a stock holding. Rectangle size is proportional to portfolio weight by value. Rectangle fill color is based on return % from average buy price:
- Deep red (#8b0000): below -5%
- Red (#e84040): -2% to -5%
- Light red (#f08080): 0% to -2%
- Gray (#888888): near 0%
- Light green (#90ee90): 0% to +2%
- Green (#00c087): +2% to +5%
- Deep green (#006400): above +5%

Each rectangle contains (centered, white text):
- Line 1: ticker symbol in bold (e.g., "AAPL", "005930")
- Line 2: current price ("$189.50" or "₩83,200")
- Line 3: return percentage ("+3.24%" or "-1.10%")
- Line 4 (only if box is large enough): valuation ("₩1,230,000")

Use realistic sample data with a mix of Korean stocks (삼성전자, SK하이닉스, NAVER) and US stocks (AAPL, NVDA, TSLA, MSFT). Make some positive, some negative, varied sizes.

Thin white borders (#ffffff at ~10% opacity) between rectangles.

**Typography:** Inter for numbers and English, clean monospaced feel for numbers (tabular-nums). Overall feel: dense, precise, professional — like a real trading terminal.

---

## Page 2: 거래내역 (Transaction History)

Design the transaction history page of the same stock portfolio app. Same dark mode, same header as Page 1, but with "거래내역" tab active.

**Filter Bar (below header):**
A horizontal bar with:
- Left side: pill-style filter buttons — [일] [주] [월] [전체] — "전체" is active (filled with #4a9eff, white text), others are outlined gray
- Center: a search input field with placeholder "종목 검색..." and a search icon, dark background, subtle border
- Right side: a "+ 거래 추가" button in blue (#4a9eff) with white text and rounded corners

**Transaction Table:**
Full-width table with dark background, row dividers in #2a2a2a, column headers in small gray uppercase text. Columns:
- **날짜** — "2025.06.12"
- **종목** — ticker in white bold + full name below in small gray (e.g., "AAPL" / "Apple Inc." or "005930" / "삼성전자")
- **구분** — a small pill badge: BUY in green background (#00c087, dark green text), SELL in red background (#e84040, white text)
- **수량** — "10주" right-aligned
- **단가** — "$189.50" or "₩83,200" right-aligned, monospace
- **총액** — "$1,895.00" or "₩832,000" right-aligned, slightly brighter
- **메모 (거래일지)** — gray italic text, truncated with ellipsis if too long (e.g., "실적 발표 전 분할매수", "목표가 도달, 부분 익절")

Show about 8-10 rows of realistic sample data mixing KRW and USD transactions.

**Add Transaction Modal (shown as overlay):**
A centered modal with a dark card (#1e1e1e), slightly lighter than the page background, with a subtle shadow and border. Contents:
- Title "거래 추가" in white bold, top left
- Form fields (label above input, dark input bg, rounded border):
  - 종목 티커 (text input) + currency selector [KRW / USD] toggle pills inline
  - 구분: two toggle buttons [BUY] [SELL] — one selected in green
  - 날짜: date picker input
  - 수량: number input
  - 단가: number input with currency prefix symbol
  - 메모: multi-line textarea, placeholder "매수/매도 이유, 시장 상황, 전략 등..."
- Bottom: [취소] ghost button + [저장] filled blue button, right-aligned

**Typography and feel:** Same as Page 1 — professional trading tool, high information density, dark mode, precise.
