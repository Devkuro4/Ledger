# Devnet native trade acceptance

## Current evidence

The existing Velocity probe reads markets. On 6 December 2026, the public Solana Devnet RPC and Velocity SDK returned SOL-PERP, BTC-PERP, and ETH-PERP as active. At slot 529944541, their oracle slot was 529054180, a lag of 890361 slots. The deployment reported a 10-slot AMM freshness threshold. No wallet order or fill was attempted in this check.

`POST /api/devnet/receipt` is authenticated and restricted to the verified Devnet RPC. It returns a finalized transaction's network fee in SOL lamports. Connections exposes it under Devnet diagnostics. The automated proof uses fixtures for a finalized success, a finalized failure that still pays a fee, missing metadata, a pending or unknown signature, and validation failures. It establishes receipt handling and no trade execution.

## One-market round trip

- [ ] Verify venue and Devnet program identity, tradeable market, fresh oracle, matching liquidity, and a test wallet with SOL for fees and venue collateral.
- [ ] Commit a plan with an immutable ID and version. Record a Guard decision before the wallet prompt, using the current account and exposure. Strict denial must leave the wallet unopened.
- [ ] Present the exact size, limit, test network, and estimated network fee. Let the trader approve and sign. Record the order intent and signature, then distinguish submitted, finalized, and filled.
- [ ] Reconcile actual entry fills using the venue program, account, order ID, and fill IDs. Capture network fees from the trader-paid transaction and trading fees from the matched fill records.
- [ ] Build a reduce-only close for the confirmed remaining position. Keep it available during Guard or Eclipse restrictions. Verify the trader's wallet approval, the closing fills, and zero remaining exposure.
- [ ] Show entry and exit receipts on one Journal record linked to the original plan and Guard decision. Record network fees in SOL and fill fees in their quote asset. Store signatures, slots, fill IDs, timestamps, sizes, and prices. Keep missing amounts unknown and make replaying the same evidence idempotent.
- [ ] Attach the two public Devnet transaction links, fill evidence, and a Journal screenshot or export with the test network label. Record partial, rejected, and failed outcomes accurately.

Use a funded test wallet only. The receipt route does not submit or sign transactions.
