# LEDGER — YOU VS. YOU. | Hackathon release candidate

## Submission description
LEDGER is a behavioral intelligence and trading discipline workspace for traders. It connects commitments, risk rules, trading activity and coaching so users can review whether their actions matched their intentions, independently of profit or loss. Lantern provides consent-based, evidence-grounded coaching across the workspace; Eclipse provides voluntary recovery without blocking reductions. The current terminal is a paper perpetual-style simulator with Coinbase spot reference data. Solana Devnet connectivity, Velocity market discovery and transaction receipt inspection are read-only; native execution is not implemented or proven.

## Demo (approximately 3 minutes)
1. Open the deployed frontend or run locally. Select local preview / practice trade. Explain that all paper positions and scenario prices are simulated.
2. Overview: show market quotes, equity and discipline; switch to Trade from a market.
3. Commit: demonstrate a long or short plan with entry, stop, target, size, leverage and rationale. Use the guided practice if available. Guard: demonstrate a strict risk violation and a corrected trade. In Trade show candles, depth, position and history; clarify Coinbase is a spot reference, not a Solana execution venue.
4. Close or reduce the simulated position. Show the recorded execution in Replay and the Journal. Open Mirror and Progress to show plan adherence, not profitability as a discipline score.
5. In Lantern or the mini assistant, ask a question about recorded patterns after explicitly consenting. If the provider is unavailable, demonstrate existing deterministic coaching instead. Open Eclipse to show voluntary recovery and the ability to close an existing position.
6. Connections: display Devnet program/market readiness or a real read-only receipt, if available. Do not claim a signed order or confirmed fill unless a real verified round trip exists. Show external import and source labels. End with “Master the trader, not just the trade.”

## Deployment and final acceptance (owner must execute)
- Install Node >=22.12 (Vite 8 requires >=22.12), run `npm ci`, `npm test`, `npm run lint`, `npm run build`. Run `python -m unittest discover -s tools -p 'test_*.py'`.
- Review/apply existing Supabase migrations 001–006 on the intended project only; use `supabase/verify_journal_security.sql` as appropriate. Confirm distinct accounts cannot access each other's records. Do not blindly rerun migrations against production.
- Frontend Render variables: `VITE_API_BASE_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`. Backend: `FRONTEND_URL` exact deployed origin, `SOLANA_NETWORK=devnet`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `HELIUS_RPC_URL`, `GROQ_API_KEY`, `GROQ_MODEL`. Keep keys outside Git; do not use VITE_ for secrets. Existing `render.yaml` defines both services. If changing hosting, update the exact allowed origin.
- Redeploy backend and frontend together. Confirm backend `/health`, guest candle/depth access, signed-in coach access, denied anonymous coach/RPC, sign-up/sign-in/sign-out, refresh and cross-device sync. Test Desktop and Mobile UI, voice support, exports, market outage handling, blocked strict entry, reduce-only exits during pause, recovery persistence, imported record deduplication and the demo flow.
- Native Devnet acceptance: follow `DEVNET-TRADE-ACCEPTANCE.md`. Still requires a funded test wallet, tradable venue/fresh oracle/liquidity, wallet signable order, entry/exit reconciliation and actual fee evidence. No fake signatures or fills. Paper simulation does not establish hackathon on-chain eligibility. Confirm rules on https://hackathons.solana.com/ before submitting.
- Submit current repo, tested live URL, short demo video and description through the official hackathon page; disclose what was built during the hackathon, and the current paper/read-only scope. Verify exact deadline and required fields in the portal. No submission has been made.

## References consulted
- Coinbase Advanced dashboard: https://help.coinbase.com/en/coinbase/trading-and-funding/advanced-trade/dashboard-overview
- Kraken Pro interface: https://support.kraken.com/articles/kraken-pro-trading-interface-guide
- Kraken Pro order flow: https://support.kraken.com/articles/360056804571-how-to-place-orders-with-the-kraken-pro-app

## Release verification
182 automated JavaScript/TypeScript tests and 8 Python tests passed. Changed TS/TSX files transpiled without syntax diagnostics (not a full type check). Full production build could not run: Vite is not installed and offline npm installation failed on uncached `ws`. No live provider credentials or browser deployment were exercised. See `SUBMISSION_TEST_RESULTS.txt` for the current automated test output.

## Sponsor integrations — current release

- **Phoenix**: Trade → Order Book → Phoenix perps. The backend requests the documented Rise `/v1/view/orderbook/{symbol}` endpoint for SOL, BTC and ETH, validates symbol, slot and price/size tuples, and normalizes the bid/ask depth. The terminal identifies the venue and observation time. Coinbase spot remains the chart and paper execution reference; Phoenix data does not trigger or price paper fills. A failed Phoenix request is displayed as unavailable, not replaced with unlabeled spot data. Native Phoenix transactions and trade history synchronization are not implemented.
- **Solflare and Phantom**: Connections → Solflare / Phantom. Explicit injected-wallet selection, public address validation, optional confirmed Devnet balance/transaction-reference lookup, disconnect/clear, and account-change listeners while the wallet panel is mounted. The application requests no private keys or signatures. Wallet ownership, connection and native transaction signing are distinct capabilities. A manually entered address is not proof of ownership. Reconnect after navigating away if necessary. No on-chain orders or deposits are enabled.
- **World ID**: Connections lists the proposed optional identity integration and links to the developer portal. It does not issue verification or achievement badges. To complete it, register a World ID relying party, configure an action, install the current IDKit SDK, implement server-generated signed RP contexts and server-side verification, and bind successful proofs to authenticated LEDGER users with replay protection and a deletion policy. Do not claim World ID integration is live in submission.

### Sponsor demo and verification
1. Open Trade, enable Order Book and choose Phoenix perps. Verify a real slot and depth after deployment; switch to Coinbase and confirm the source changes.
2. Open Connections, connect Solflare or Phantom, and inspect the public Devnet balance. Switch providers, disconnect, and test account changes.
3. Commit a paper plan, evaluate Guard, simulate entry and reduction/exit, and open the recorded execution in Replay and Journal. Clearly label all simulated execution.
4. Demonstrate World ID only as planned until registered verification succeeds; do not claim proof of humanity based on a wallet address.
5. Before submitting, deploy both frontend and backend and exercise all live flows. Native Solana perpetual execution has not been demonstrated and eligibility must be checked against the track rules.

References: https://github.com/Ellipsis-Labs/rise-public/blob/master/ts/src/api/orderbook/client.ts ; https://github.com/Ellipsis-Labs/rise-public/blob/master/ts/src/api/orderbook/types.ts ; https://docs.solflare.com/solflare/technical/integrate-solflare ; https://docs.phantom.com/ ; https://developer.world.org/ ; https://github.com/worldcoin/idkit .
