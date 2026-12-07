# LEDGER v0.30–v0.33 cumulative terminal upgrade

Apply the archive at the repository root over v0.29. Both frontend and backend changed; redeploy both. No new npm packages, migration or credentials. Preserve your existing environment files. The API remains authenticated, origin-restricted, and devnet-only for RPC. Native execution is not enabled.

## Implemented
- v0.30: existing chart modes/colors, OHLC hover and zoom retained; horizontal/crosshair, trend, Fibonacci, percentage measurement, optional OHLC snapping, undo/clear/hide, SMA20/EMA20. Drawings are market/timeframe-specific in memory; not synced, not persistent across page reloads. Two-point drawings need both endpoints visible. Chart level overlays show only prices in the plotted range.
- v0.31: plan-first simulated ticket retained, with directional gross notional/margin/risk/reward estimates, standalone sizing calculator, leverage slider, allocation shortcuts and reduction shortcuts. Calculator is a preview and cannot mutate the immutable commitment. Actual opening and reduction still go through existing revision-checked account actions. Existing manually triggered simulation stops remain unchanged. No fabricated liquidation/funding/slippage estimates or native order modes.
- v0.32: active plan and paper position overlays, links to Lantern and Replay, historical spot candle playback for supported completed simulated markets with separate execution markers and bounded historical API requests. Not a verified perpetual history or proof of intrabar sequencing. External records retain the existing event-only replay. Recent closes may require waiting for the last spot candle to finish; long histories beyond the bounded window are unavailable. Spot depth from Coinbase aggregated snapshots, 15 levels per side, cumulative size, bid/ask filters, 15-second refresh and stale Level 1 fallback. This is public spot data, not perpetual liquidity. Provider data not live-tested here.
- v0.33: responsive terminal controls, focus styling, compact monochrome panel sizing, semantic red/green, reduced motion, mobile control sizes. Does not establish pixel-perfect fidelity without browser inspection.

## Verification and limits
Run `npm.cmd install`, `npm.cmd test`, `node --experimental-strip-types --test tests/*.test.ts tests/*.test.mjs`, `npm.cmd run build`, then `npm.cmd run dev`. Full combined suite passed 127 tests in the authoring environment; source syntax checks and standalone strict chart-model checks passed. Full build blocked by absent vite/client definitions, and live browser/market-provider verification has not been performed. Local Vite does not serve market data by itself; configure existing VITE_API_BASE_URL to the deployed API and deploy backend first for new depth/history features. Existing production API origin restrictions apply; local development may need an explicitly configured permitted development deployment.

Not implemented: complete TradingView drawing/indicator suite, multi-chart, draggable panels, full free-form Lantern, live native order management, funding/liquidation, streaming exchange-specific book, and final pixel-level browser audit. Native trading on hold. Existing security audit and external sync blockers remain.

## Acceptance checklist
- Light/dark at 1440px, 1024px, 390px; keyboard focus, reduced motion, no clipped prices.
- Select market and timeframe; draw two points, toggle snap/hide, undo; switch market and confirm isolation.
- Toggle SMA/EMA, inspect crosshair and OHLC. Verify overlays correspond to selected committed plan and actual paper position.
- Verify real spot book timestamps and fallback on network interruption; no stale data mislabeled live.
- Calculate long/short sizing and compare plan ticket; open simulated trade using existing rules and confirm rejection when appropriate. Reduce/close without Guard blocking the exit.
- Replay completed paper trade with known history; compare event markers with recorded fills. Unsupported records show event-only playback.
- Confirm browser console, build and production deployment; do not call pixel-level work complete until this is done.
