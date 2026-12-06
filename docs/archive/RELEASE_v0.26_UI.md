# LEDGER v0.26 UI refresh (incremental patch over v0.25)
Extract at repository root after applying v0.25. Run npm install if needed, npm test, npm run build, then preview before pushing.

- Monochrome landing page, portfolio overview, dual navigation rail, compact trading workspace, responsive controls and shared light/dark tokens.
- Chart preferences are local to this browser: bullish/bearish colors, wick, volume, grid and background, monochrome/classic presets. No account sync for appearance.
- Realized equity history uses recorded paper closes, including partial closes; no fabricated price history. Live reference equity remains separate. Candle data is Coinbase spot, not a perpetual oracle.
- Existing plan-first simulation and Guard checks retained. Chart market changes clear the previous scenario price. Risk-reducing position controls remain accessible by expanding each position.
- Existing Lantern topic-based review, not a newly implemented general chat. All other existing workspace pages receive shared theme styling.
- No live order book, native execution, new database migration, font download, or paid service. Satoshi and JetBrains Mono use installed fonts if available, otherwise system fallbacks. Layout is adapted rather than a pixel-perfect reproduction.

Validation: 111 automated JS tests passed (108 existing + 3 appearance-model tests); 33 TS/TSX source files parsed without syntax errors. Production build unavailable in this environment because vite/client and frontend dependencies are absent. Browser rendering, responsiveness, contrast and live account workflows have not been verified. Security audit is not included in this UI patch.
