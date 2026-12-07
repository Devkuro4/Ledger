# LEDGER v0.29 — Professional terminal / phase 1
Apply these changed files over v0.28. No migration, environment variable or package changes.

- Searchable reference markets (SOL/USD, BTC/USD, ETH/USD), keyboard Escape, outside click dismissal, persistent local favorites.
- Existing Coinbase ticker feed now exposes optional rolling 24h open/high/low/base volume and best bid/ask. Missing, invalid or stale values are suppressed; spread is calculated from valid bid/ask only. These are spot references, not perpetual contract marks, funding, open interest or execution liquidity.
- Compact market and paper account ribbons, chart-first workspace, Level 1 quote panel, existing plan-first ticket, account dock with positions, actual recorded simulated fill history and simulated asset summary. Existing manual scenario controls and readiness diagnostics remain available. No exchange orders are introduced.
- Desktop three-column layout, intermediate two-column layout, stacked small-screen layout; both themes use existing tokens. Chart appearance is unchanged.

Run `npm.cmd test`, `node --test tests/*.test.mjs`, `npm.cmd run build`, `npm.cmd run dev`. Check market picker in both themes, favorites after reload, stale/missing quote state, plan selection and mismatched market rejection, warning acknowledgement, entry and reductions, recovery restrictions, dock tabs and mobile overflow. Do not deploy until local build and checks pass.

Verified here: 106 TypeScript tests and 13 server tests pass; 37 source files transpile with no syntax diagnostics; strict type check of valuation and market ribbon model passes. Full production build fails because Vite dependencies/type definitions are unavailable in this environment; browser rendering and live provider fields are not verified. Full order book, advanced drawing tools, advanced order types, historical replay and drag-and-drop layout remain future phases. The quote panel uses Level 1 only, not fabricated depth. Native remains paused.
