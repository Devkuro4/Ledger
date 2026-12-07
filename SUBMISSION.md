# LEDGER — YOU VS. YOU. | Paper trading submission release

## Product description
LEDGER is an AI-powered trading discipline and behavioral intelligence workspace. It connects traders' commitments, risk rules, executions and reflections so they can understand how they trade, independently of profitability. Lantern delivers consent-based coaching across the workspace, while Eclipse supports voluntary recovery and never blocks risk-reducing paper exits. Master the trader, not just the trade.

## What is demonstrable
The hackathon release uses virtual USD collateral (a new empty paper account begins with $1,000). Users can commit a long or short plan, evaluate Guard, enter and reduce or close a simulated position, and inspect the resulting records in Journal, Mirror, Replay and Progress. Live Coinbase spot reference data is not executable perpetual liquidity; a separate optional Phoenix perpetual order book shows reference depth and spread when reachable. Solflare and Phantom are optional public wallet connections, not paper account funding. No real order is transmitted, no wallet signature is requested for trading, and no on-chain fee, funding, liquidation or transaction signature is simulated. Mainnet execution is planned for production, subject to integration and security testing. World ID and unfinished native execution diagnostics are out of the user-facing release scope.

## Three-minute demo
1. Open the deployed app in a fresh browser, use local preview or sign in. Show the paper trading indicator, inline Market Watch and virtual balance. Explain live reference quotes versus simulated fills.
2. Open Commit. Select a supported market and enter a valid entry/stop/target, size, leverage, risk limit and rationale. Use the guided practice if feeds are unavailable; label its scenario prices as simulated. Show Guard's rule evaluation and a permitted entry. Never represent a reference quote as a confirmed fill on a venue.
3. Open Trade, show chart, order book, plan and ticket. If available, select Phoenix perps as a separate order book; if unavailable, show its unavailable state or choose Coinbase explicitly. Execute the paper position. Show P&L, position size and the ability to reduce or close.
4. Open Eclipse and voluntarily pause new entries; reduce or close the position during the pause. Open Journal and Replay, then Mirror and Progress. Show actual recorded plan adherence and execution evidence, not a manufactured discipline score.
5. Ask Lantern about the recorded trade using Mini Lantern or the main chat after consenting. If AI is unavailable, show deterministic review instead. Optionally connect Solflare or Phantom under Connections; do not deposit or sign an order. Finish with “Master the trader, not just the trade.”

## Deployment and final acceptance (owner must perform)
- Install Node >=22.12. Run `npm ci`, `npm test`, `npm run lint`, `npm run build` and `python -m unittest discover -s tools -p 'test_*.py'`. On PowerShell use `npm.cmd` if necessary.
- Apply existing Supabase migrations 001–006 only if not already applied, on the intended project; review `supabase/verify_journal_security.sql`. Verify cross-account isolation. No new migration is required for this release.
- Keep existing environment files outside Git. Frontend Render: `VITE_API_BASE_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`. Backend: exact `FRONTEND_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `GROQ_API_KEY`, `GROQ_MODEL`, and existing `SOLANA_NETWORK=devnet` / `HELIUS_RPC_URL` if required by hosting configuration. Internal Devnet helpers are retained for future work, not exposed as trading features.
- Deploy frontend and backend together. Confirm `/health`, guest market endpoints, signed-in coaching, denial of anonymous protected requests, session refresh, account isolation and cross-device sync. Test desktop/mobile, full paper entry and exit, Coach warning acknowledgement, Eclipse reduction, reload, exports and import deduplication. Verify live Phoenix data, both wallet connections and voice support only if demonstrating them.
- Submit repo, working URL, short demo video, description and disclosures through https://hackathons.solana.com/. Confirm track eligibility and deadline directly with organizers: simulated trading does not prove native Solana execution, and paper-only eligibility is not established by this release. No submission has been made.

## Sponsor disclosure
Phoenix: optional public order-book integration; no execution, collateral or fill synchronization. Solflare and Phantom: optional injected wallet connection and public address display, no trading signature or custody. World ID: deferred, not implemented. The application does not claim to have verified a live integration without live acceptance testing.

References: https://www.phoenix.trade/learn/trade-perps-with-api ; https://github.com/Ellipsis-Labs/rise-public ; https://docs.solflare.com/solflare/technical/integrate-solflare ; https://docs.phantom.com/ .

## Verification
See `docs/history/PAPER_RELEASE_TEST_RESULTS.txt` for historical test outcomes, and run `npm test`, `npm run lint`, and `npm run build` for current verification. This is a source release, not evidence of a deployed live service or an accepted hackathon submission.
