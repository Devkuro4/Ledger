# LEDGER v0.5 — cumulative development checkpoint
You vs. You. Trade anywhere. Improve everywhere.

## Start
Node 22.16+; `npm install`, `npm run dev`, open http://localhost:5173. `npm test` runs the dependency-free engine tests; `npm run build` requires installed dependencies. The older standalone preview is not included because it does not represent this version.

## Scope and status
- Phase 1: React shell, optional Supabase Auth/profile onboarding, SQL draft and deterministic engine. Database policies and full browser build still unverified.
- Phase 2: responsive monochrome workspace with scenario quote chart, plan-first ticket, positions and execution history. Chart is manual scenario data, not real market candles.
- Phase 3: Phantom/Solflare address connection and public-address lookup; devnet/mainnet public RPC balance and recent signature references. No signing. RPC and extensions not live-tested. No perpetual-specific fill decoding. Drift devnet is a candidate, not an implemented adapter.
- Phase 4: paper position lifecycle, simulated collateral availability, long/short, partial reductions, close, stop/target on manual price update, realized P&L and journal linkage. Not actual on-chain execution; no fee, funding, liquidation, live quotes, resting order or margin engine. Paper balance and open positions are memory-only; local preview plan/history persists for browser session. Reload resets the paper book, so use one uninterrupted session for testing.
- Phase 5: immutable-by-UI plan creation, Guard modes and paper account checks. Strict blocks risk-increasing orders; reductions remain available. Rule data is local; commitment-period/cooling-off enforcement and server-side validation remain unimplemented. Daily loss is gross realized loss for UTC day; equity is simulated realized balance, not mark-to-market. Plan-level risk checks are not portfolio margin calculations.
- Phases 6–10: foundational views only, no external AI, live external trading integration, production security or deployment.

## Walkthrough
Complete onboarding, create a SOL-PERP long plan with entry 150, stop 147, target 159, size 1, leverage 3 and rationale. In Trade select plan, enter 150 as scenario price and open paper position. Change price to 147 and apply it; the position closes at the scenario price. Review Mirror/Replay. Create a second plan to try a partial reduction. To explore RPC, navigate to Connections, select devnet and enter a public address or connect an installed wallet, then read balance/history. Raw account references are not trade evidence and never feed discipline scores.

## Supabase
Use an isolated project. Apply SQL migrations 001 and 002 only after review. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (check src/auth.ts for names). Never put service-role secrets in browser env. Only onboarding profile persists in Supabase today; all other workspace data is preview-only. Do not deploy real-money trading.

## Verification
21 node tests passed; core modules strict TypeScript checks passed; TS/TSX transpile syntax checked. Full React typecheck/build blocked by unavailable dependencies (vite/client missing). No browser, wallet, live RPC, protocol, Supabase or security audit performed.

## References / next integration
- https://solana.com/developers/docs/rpc/http/getbalance
- https://solana.com/developers/docs/rpc/http/getsignaturesforaddress
- https://solana.com/developers/templates/drift-hello-world
Verify current protocol availability, devnet programs, SDK version, wallet authorization, collateral instructions, reduce-only orders, protective orders, account reconciliation and transaction confirmation before enabling actual execution. Server authorization, credential protection, rule versioning and data deletion must be verified before production.
