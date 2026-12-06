# LEDGER — YOU VS. YOU.

**Master the trader, not just the trade.**

LEDGER is a trading discipline and behavioral intelligence workspace connecting Overview, Trade, Commit, Guard, Mirror, Replay, Lantern, Progress, Eclipse, Journal and Connections. It is designed to record trading decisions once and reuse the evidence across the product. Lantern is a consent-based coach, not a trading signal or order execution agent.

## Start here
- [Submission guide, demo walkthrough and remaining release checks](SUBMISSION.md)
- [Native Devnet trade acceptance checklist](DEVNET-TRADE-ACCEPTANCE.md)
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
- Paper trading: plan-first simulated long/short positions, guarded entries, partial and full closes, paper stop/target triggers, journal and behavioral review. Coinbase spot candles, ticker and depth are reference data, not perpetual liquidity. Fees, funding, liquidation and real fill slippage are not modeled.
- Solana: Devnet identity checks, wallet diagnostics, read-only Velocity discovery and receipt inspection. No wallet-signed native orders or verified entry/exit round trip.
- Coaching: shared Lantern, Mini Lantern and Eclipse chat; provider availability and user consent are required. Browser voice support varies. Deterministic review remains available without AI.
- Persistence: local preview and signed-in Supabase journal with revision-based sync; live RLS and cross-device acceptance must be checked before release.

Deployment configuration lives in `render.yaml`. See `SUBMISSION.md` for environment variables, final smoke checks and limitations. No profit guarantee, medical diagnosis, or automated trade execution.
