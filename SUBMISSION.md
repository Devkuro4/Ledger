# LEDGER — YOU VS. YOU. | Paper trading submission release

## Product description
LEDGER is an AI-powered trading discipline and behavioral intelligence workspace. It connects traders' commitments, risk rules, executions and reflections so they can understand how they trade, independently of profitability. Lantern delivers consent-based coaching across the workspace, while Eclipse supports voluntary recovery and never blocks risk-reducing paper exits. Master the trader, not just the trade.

## What is demonstrable
The hackathon release uses virtual USD collateral (a new empty paper account begins with $1,000). Users can trade directly from the ticket or use a prior commitment, set a virtual balance when no position is open, evaluate Guard, enter and reduce or close a simulated position, and inspect the resulting records in Journal, Mirror, Replay and Progress. Live Coinbase spot reference data is not executable perpetual liquidity; a separate optional Phoenix perpetual order book shows reference depth and spread when reachable. Solflare and Phantom are optional public wallet connections. The Overview reads the public Devnet SOL balance separately; wallets do not fund paper orders. No real order is transmitted, no wallet signature is requested for trading, and no on-chain fee, funding, liquidation or transaction signature is simulated. Mainnet execution is planned for production, subject to integration and security testing. World ID and unfinished native execution diagnostics are out of the user-facing release scope.

## Three-minute demo
1. Open the deployed app in a fresh browser, use local preview or sign in. Show the paper trading indicator, inline Market Watch and virtual balance. Explain live reference quotes versus simulated fills.
2. Open Trade and choose Direct trade. Select long or short, enter size and leverage, use a fresh Coinbase mark or an explicitly manual simulated fill, and optionally set stop/target. New workspaces default to Coach with commitments optional. Acknowledge any warning as needed. Also demonstrate a separately committed setup if showing plan adherence. Commitments are optional for all direct paper orders, including existing accounts with the old require-plan preference. Strict Guard continues to enforce all other applicable risk and timing rules. Never represent a reference quote as a confirmed venue fill.
3. Show the updating chart, order book, order ticket and position. Coinbase is the default reference venue. If available, select Phoenix perps as a separate order book; if unavailable, show its unavailable state or choose Coinbase explicitly. Execute the paper position. Show P&L, position size and the ability to reduce or close.
4. Open Eclipse and voluntarily pause new entries; reduce or close the position during the pause. Open Journal and Replay, then Mirror and Progress. Show actual execution evidence. A direct order is recorded as unplanned; use a committed trade to demonstrate plan adherence.
5. Ask Lantern about the recorded trade using Mini Lantern or the main chat after consenting. If AI is unavailable, show deterministic review instead. Optionally connect Solflare or Phantom under Connections; do not deposit or sign an order. Finish with “Master the trader, not just the trade.”

## Deployment and final acceptance (owner must perform)
- Install Node >=22.12. Run `npm ci`, `npm test`, `npm run lint`, `npm run build` and `python -m unittest discover -s tools -p 'test_*.py'`. On PowerShell use `npm.cmd` if necessary.
- Apply existing Supabase migrations 001–006 only if not already applied, on the intended project; review `supabase/verify_journal_security.sql`. Verify cross-account isolation. No new migration is expected for this release because funding and direct-order metadata are stored within the existing journal JSON; live schema acceptance still needs verification.
- Keep existing environment files outside Git. Frontend Render: `VITE_API_BASE_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`. Backend: exact `FRONTEND_URL` is required; `SUPABASE_URL` and `SUPABASE_ANON_KEY` enable account services, `GROQ_API_KEY` and `GROQ_MODEL` enable Lantern, and `SOLANA_NETWORK=devnet` / `HELIUS_RPC_URL` enable optional read-only wallet lookup. Public market endpoints do not require those optional credentials. Internal Devnet helpers are retained for future work, not exposed as trading features.
- Deploy frontend and backend together. Confirm `/health`, guest market endpoints, signed-in coaching, denial of anonymous protected requests, session refresh, account isolation and cross-device sync. Test desktop/mobile, full paper entry and exit, strict rejection, Eclipse reduction, reload, exports and import deduplication. Verify live Phoenix data, both wallet connections and voice support only if demonstrating them.
- Submit repo, working URL, short demo video, description and disclosures through https://hackathons.solana.com/. Confirm track eligibility and deadline directly with organizers: simulated trading does not prove native Solana execution, and paper-only eligibility is not established by this release. No submission has been made.

## Sponsor disclosure
Phoenix: optional public order-book integration; no execution, collateral or fill synchronization. Solflare and Phantom: optional injected wallet connection, public address and separate Devnet SOL balance lookup, no trading signature or custody. World ID: deferred, not implemented. The application does not claim to have verified a live integration without live acceptance testing.

References: https://www.phoenix.trade/learn/trade-perps-with-api ; https://github.com/Ellipsis-Labs/rise-public ; https://docs.solflare.com/solflare/technical/integrate-solflare ; https://docs.phantom.com/ .

## Verification
See `docs/RELEASE_VERIFICATION.md` for current test and build outcomes. This is a source release, not evidence of a deployed live service or an accepted hackathon submission.

## Paper execution limits
Market-reference and explicitly manual fills only; no pending limit-order queue, real fills, fees, funding or liquidation. Optional stop/target simulation evaluates observed fresh quotes only while the Trade screen is open; it is not an exchange-hosted stop and does not run when the browser is closed. Wallet balance lookup and market feeds are read-only and require network availability.
