# LEDGER v0.19 — Commit

Patch for the v0.18 Live Equity source baseline. Extract into the root of the existing Ledger repository; this is not a standalone project. No environment variables, dependencies, backend edits or SQL migrations are needed. Keep your existing Supabase journal and migrations 001–005. Do not reset the database.

## Changes
- Platform/account-aware plans, optional reusable setup names and emotional check-ins, range-based entries, planned maximum loss, explicit MetaTrader contract multiplier, conservative gross risk/reward estimates in quote currency.
- Valid draft snapshots, committed revisions, cancellation timestamps, configurable expiry (24 hours by default, 0 disables), near-expiry reminder on plan history, matched/completed/superseded status.
- New revisions append rather than replacing original trading parameters. Cloud compare-and-swap rejects concurrent revisions and changes to consumed commitments. Existing plan IDs and paper position snapshots remain intact. New paper entries must fall within the explicit range; legacy entries retain their original 0.5% tolerance. External matching respects historical lifecycle times and platform when present; ambiguous matching is not automatically resolved.
- Reusable setups via copying prior plan details. New risk-limit field required for new explicit-platform commitments; legacy plans remain valid. Paper and external plans remain separate.

## Verify after deployment
1. Sign in with your existing account and verify historical paper positions and execution records still appear.
2. On Commit, use paper trading, SOL-PERP long, entry range 149–151, stop 147, target 159, size 2, leverage 3, maximum planned loss 8, reasoning. Gross risk 8, reward 16, ratio 2:1 before costs. Commit, expand the history entry and open Trade via Review in Trade.
3. Revise the unused plan with a different range/risk limit; ensure original is retained as superseded and only new revision appears in Trade.
4. Save a valid draft; ensure it cannot appear in Trade. Use Commit draft to append a committed revision.
5. Create a plan with a short expiry (e.g. 1 hour), confirm expiry/reminder behavior and cancel a spare plan. Cancelled/expired plans cannot open positions.
6. Sign in on a second device and verify revisions and cancellation synchronize. Open a paper position at an in-range price, close it, and check matched/completed status and Mirror. Out-of-range entry should fail.
7. Create an external Solana/MetaTrader plan with a distinct account reference. It should not appear in paper Trade. The existing JSON import can infer a unique match; it is not verified exchange synchronization.

## Verification and limitations
- 85 automated tests passed locally (77 existing + 8 new). Strict TypeScript checking passed for the changed core modules. All frontend source files passed TypeScript transpile syntax diagnostics.
- Full production build and browser/cloud integration were not verified here: Vite/React/Supabase dependencies are unavailable in this runtime and offline npm install failed (ENOTCACHED). Run `npm.cmd install`, `npm.cmd test` and `npm.cmd run build` on your machine or check Render build logs before deployment.
- Revision history is application-enforced through the current journal; a user with direct database access can still modify their own JSON. Server-authoritative timestamp/audit enforcement, incomplete draft editing, manual ambiguous-match correction, true external fill verification, account-wide Guard rules and native execution remain future work. Matching remains inferred until verified/linking work is implemented. The existing 500-record/256-KiB journal limits remain.
- Planned estimates assume linear instruments and user-supplied MetaTrader contract multiplier; no currency conversion, actual fees, funding, slippage or guaranteed realized loss. Default expiry is a product decision, not an MVP-prescribed value.
