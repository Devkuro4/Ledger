# LEDGER — YOU VS. YOU.

**Master the trader, not just the trade.**

LEDGER is a trading discipline and behavioral intelligence workspace connecting Overview, Trade, Commit, Guard, Mirror, Replay, Lantern, Progress, Eclipse, Journal and Connections. It is designed to record trading decisions once and reuse the evidence across the product. Lantern is a consent-based coach, not a trading signal or order execution agent.

## Start here
- [Submission guide, demo walkthrough and remaining release checks](SUBMISSION.md)
- [Current verification and audit fixes](docs/RELEASE_VERIFICATION.md)
- [Historical development notes](docs/history/README-historical.md)

## Quick start
Use Node.js 22.12 or later. From the root:
```bash
npm ci
npm run dev
```
Open the URL printed by the development server. Use local preview / guided practice for paper trading. Configure optional integrations from `.env.example`; do not commit private keys or environment files. On Windows, use `npm.cmd` if PowerShell blocks `npm`.

```bash
npm test
npm run lint
npm run build
python -m unittest discover -s tools -p 'test_*.py'
```

## Current scope
- Paper trading: direct or committed simulated long/short positions, editable virtual USD balance, guarded entries, partial and full closes, optional direct-order stop/target triggers while the terminal is open, journal and behavioral review. Commitments are optional for all direct paper orders. New accounts default to Coach; other existing Guard limits are retained. Direct orders are recorded as unplanned. Coinbase spot candles, ticker and depth are reference data; the chart updates from observed quotes and uses public snapshots as a fallback. They are not perpetual liquidity. Exchange fees, funding, liquidation, pending limit orders and real fill slippage are not modeled. Virtual balance changes are separately recorded and are not trading profit.
- Solana: optional Solflare or Phantom public wallet connection; the Overview shows a separate read-only Devnet SOL balance for a valid connected or entered address. Phoenix perpetual order books are available as an independent market reference where reachable. Mainnet execution is planned for production, subject to integration and security testing; no on-chain orders or funding are enabled.
- Coaching: shared Lantern, Mini Lantern and Eclipse chat; provider availability and user consent are required. Browser voice support varies. Deterministic review remains available without AI.
- Persistence: local preview starts at $1,000 with no fabricated trades, saves in browser local storage (same browser/origin, not cross-device), and signed-in Supabase journal with revision-based sync; live RLS and cross-device acceptance must be checked before release.

Deployment configuration lives in `render.yaml`. See `SUBMISSION.md` for environment variables, final smoke checks and limitations. No profit guarantee, medical diagnosis, or automated trade execution.
