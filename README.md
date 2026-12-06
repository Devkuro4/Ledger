# v0.11 — Devnet readiness update

This release locks blockchain RPC requests to Solana devnet, adds a read-only Velocity deployment diagnostic, and changes local optional coaching to Groq. No transaction signing or perpetual SDK execution is implemented in this release. The previous paper workspace remains explicitly simulated.

## First live check

1. Run `npm.cmd install` and `npm.cmd run dev` on Windows.
2. Open Connections, optionally connect a separate test wallet, then click **Check devnet deployment**. The diagnostic checks the expected genesis hash, executable program account and test token account owner, plus optional wallet SOL balance. It does not establish faucet availability or liquidity.
3. Get test SOL only at https://faucet.solana.com/ (subject to faucet limits).
4. Compare results with https://docs.velocity.exchange/developers/velocity-sdk/setup . The faucet program address must be verified from the devnet deployment configuration before integrating test collateral.
5. For optional AI, copy `.env.example` to `.env.local`, set `GROQ_API_KEY` and an accessible `GROQ_MODEL` from the Groq console, and restart. Never share or commit secrets. This local route is not production-ready.

## Verification

33 unit tests passed, including mocked devnet checks and runtime rejection of mainnet. Live RPC and npm access failed due to DNS resolution in the build environment; full React build, SDK installation, live Groq and Supabase checks remain unverified. No actual perpetual trades have been executed.

---

# LEDGER v0.10 — cumulative development checkpoint
You vs. You. Trade anywhere. Improve everywhere.

This is a functional paper-trading and intelligence workspace, not a real-money terminal. It extends the supplied Phase 5 archive. The v2.2 product specification remains the target, not a claim that all its acceptance criteria have been met.

## Run on Windows
Node 22.16+; in the directory containing package.json:
```powershell
npm.cmd install
npm.cmd run dev
```
Open http://localhost:5173. No external keys needed for local onboarding, paper trades or deterministic coaching. `npm.cmd test` runs dependency-free unit tests. `npm.cmd run build` requires installed npm dependencies.

## Walkthrough
1. Onboard and create a SOL-PERP long plan: account `preview`, entry 150, stop 147, target 159, size 1, leverage 3, rationale.
2. In Trade choose the plan and open at 150. Apply a scenario price of 147 to close. This is NOT a live fill.
3. Inspect Mirror, Replay, Lantern, Progress. Create another plan and try a rule violation in Coach or Strict mode. Try Eclipse and close a position while paused.
4. In Connections connect an installed wallet or enter a public address and query devnet balance/signature history. No signing or perp-specific verification.
5. For external import, commit a separate plan with the corresponding account reference and market before the external execution opens. In Connections import normalized JSON (example available). Replace example with real exported data; imported records are user-reported, not verified. The example is merely illustrative. Raw TradingView alerts cannot be treated as fills.
6. Privacy & Trust offers JSON/CSV export, preview deletion, onboarding-profile deletion for signed-in users, and a public /trust page.

## Optional AI (local development only)
Copy `.env.example` to `.env.local`. Set `GROQ_API_KEY` and `GROQ_MODEL` to a model you can access; restart Vite. Do not put provider keys under a VITE_ prefix or commit the file. In Lantern, explicitly consent to sending aggregate evidence and request a review. Only four aggregate check names/counts/scores are transmitted. No names, wallet addresses, strategies, reflections or credentials. AI does not set scores or execute trades. Rate limiting and same-origin checks are local development safeguards, not a multi-user authentication system. Provider failures leave deterministic feedback intact. The local route is NOT included in the static production build; never expose the Vite dev server publicly. See https://platform.claude.com/docs/en/api/messages/create. Live provider connectivity and retention policies require verification.

## Optional Supabase
Use an isolated project; review/apply SQL migrations 001/002 and configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY. Never expose a service role key. Only onboarding profiles persist to Supabase; trading tables are intentionally read-only to clients pending a verified ingestion API. Local preview uses browser session storage for plans and paper positions; signed-in trading workspace is memory-only. No cross-device sync or production account deletion. Browser data is not a tamper-proof ledger.

## Implementation matrix
- 1: React shell, local onboarding, optional Supabase Auth/profile, draft RLS. Live auth and RLS not tested.
- 2: Monochrome workspace, scenario chart and plan-first ticket. No real candles.
- 3: Read-only Solana wallet/address/RPC; no perp SDK execution or verified fill ingestion. Live RPC and wallet testing pending.
- 4: Simulated collateral, long/short, partial reduction, closing and manual scenario stop/target triggers. No actual orders, fees, funding, liquidation or live quotes.
- 5: Guard modes; local 24-hour commitment blocks rule loosening, not safe exits. Browser controls can be bypassed. No server enforcement or historical rule audit.
- 6: Evidence counts, component scores, unmatched records, level reconstruction and scenario-only Discipline Gap. No historical market reconstruction, verified net P&L comparison or dispute audit trail.
- 7: Adaptive focus from aggregate observations, optional local Groq coaching, deterministic fallback. No multi-turn AI memory or pre-trade AI calls.
- 8: Eligible-execution streaks, personal best, weekly review, milestone and voluntary Eclipse checklist/notes. No daily volume requirements; no scheduled reminders.
- 9: Validated normalized JSON import for MetaTrader/Solana user-reported executions with duplicate/conflict checks. No automatic broker bridge, TradingView webhook or on-chain protocol reconciliation yet.
- 10: Session persistence, privacy controls, CSV formula protection, public trust disclosure, deployment configuration for static preview and tests. No production security audit, verified RLS, complete consent/retention or deletion workflow.

## Evaluation details
Four equal-weight checks: entry and size within 0.5%, leverage at or below plan, exit price within 0.5% of known planned stop/target. A manual exit or unknown reason is insufficient evidence. A score with incomplete evidence is provisional; dashboard average includes complete checks only. User-reported external exit evidence is intentionally unknown. Plan matching uses account/market/direction and a commitment earlier than execution, with explicit plan ID for native paper orders. A scenario gap equals hypothetical planned gross P&L at the same stop/target trigger minus simulated actual P&L; it is not a reliable live counterfactual. No unsupported gap for external data. Streak counts only complete adherent executions, resets on deviations/unmatched records, and skips incomplete matched reviews. No claim of financial advice or profitable outcomes.

## Deployment and release gates
Static demo can be deployed on a Vite-capable host after `npm run build` passes. Deploy only as a clearly labeled preview. Local AI route is unavailable on static hosting; configure a separate authenticated, quota-limited server before enabling remote AI. No real trading yet. Verify an active Solana perpetual protocol and supported test environment, implement wallet-authorized deposit/order/reduce-only/withdrawal and protective orders with protocol reconciliation, then test against real devnet data. Do not assume Drift is operational; current status needs verification. Verify provider costs, security, legal/privacy obligations and jurisdiction restrictions before production. Do not claim hackathon native execution requirements are satisfied by a paper trade. Remaining MVP v2.2 requirements include reusable setups, revision/status tracking and expiry, emotional check-ins, verified fills, trade correction, full account deletion, API-based external sync and robust security testing.

## Tests
See TEST_RESULTS.txt. Automated domain tests and strict core TypeScript checks; TS/TSX syntax checks. Full React dependency install/build and browser/live provider testing are blocked in the build environment by npm DNS failure. Run locally before submission.

## Deploy on Render (static preview)

Push the contents of the `ledger` directory to the repository root, including `render.yaml` and `.gitignore`. In Render choose New > Blueprint and select the repository. Supply `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (publishable or legacy anon key only). These values are public frontend configuration. Never enter a service-role key or Groq secret in a VITE_ variable. The Blueprint builds with Node 22.16.0, installs dependencies (no lockfile is supplied), runs the existing build script and publishes `dist`. Static hosting does not run the local Vite coaching middleware; use deterministic coaching until a secure backend is deployed. No mainnet trading is enabled. After deployment set the Supabase Authentication URL Configuration Site URL to your Render HTTPS URL and allow the exact redirect URL used by your application. Test sign-up and login. A successful production build and live deployment still require verification.

## Phase 12: Render API deployment
Keep the existing `ledger` static site. Push this update and sync its existing Blueprint to create `ledger-api` (free Node web service). Supply SUPABASE_URL, SUPABASE_ANON_KEY (publishable/anon only), HELIUS_RPC_URL (devnet), and GROQ_API_KEY on the backend. FRONTEND_URL is preset to https://ledger-f8g6.onrender.com; adjust if your domain changes. GROQ_MODEL defaults to openai/gpt-oss-20b; verify your account supports it. Once the API is live, open its /health endpoint, then set the static site's VITE_API_BASE_URL to the actual HTTPS backend origin and redeploy the frontend. If Blueprint sync requires the frontend value before API creation, use a temporary HTTPS placeholder and replace it before testing. Never expose Helius or Groq secrets in VITE_ variables. Signed-in users can request read-only devnet balances/history and protocol diagnostics and consent to aggregate-only Groq coaching. Local preview without a backend uses public RPC and the existing local coaching middleware. Free services may sleep; in-memory quotas reset on restart and are not a durable billing control. Health checks indicate process availability, not provider connectivity. No native trade signing, persistent journal, or external sync yet. Do not claim production readiness. Preserve the existing lockfile when copying these files into your repo; npm install updates its version metadata.

## Phase 13.1 — Velocity SDK probe (0.13)

Apply the update over v0.12 including the previous devnet fix. The Render backend build now installs the isolated, pinned `@velocity-exchange/sdk` 0.27.0 dependency under `server/velocity`; the root frontend dependencies and lockfile are unchanged. No new environment variables. Check the existing Blueprint's backend Build Command is `npm install --prefix server/velocity --omit=dev && node --check server/api.mjs`. After deployment, `/health` reports 0.13.0. Sign in, open Connections, check devnet deployment, then run SDK connectivity probe. The authenticated read-only subprocess verifies genesis, program, quote mint and reads market account metadata. It has no private key or signing capability, is time-limited, and results are cached briefly. Market names and statuses are onchain snapshots, not live executable prices. No deposits, order signing or faucet claims are implemented. If it fails, inspect the backend build logs and record the displayed error. Real SDK import/subscription and full frontend build remain unverified because npm DNS access was unavailable in the authoring environment. See https://docs.velocity.exchange/developers/velocity-sdk/setup and https://docs.velocity.exchange/developers/velocity-sdk/markets.

## v0.14 reference chart update
Trade now displays actual public Coinbase Exchange spot USD OHLCV candles and latest available trade ticker for SOL, BTC and ETH, via authenticated backend `/api/market/candles`. Supported intervals are 1m, 5m, 15m, 1h, 6h, 1D. Polling every 45 seconds; server cache 30 seconds; no additional credentials. Custom dependency-free SVG chart, not TradingView. Reference prices are not Velocity Devnet prices and do not drive the existing manual paper simulation. Native order signing remains disabled. Missing candle buckets are not manufactured; horizontal spacing represents observations rather than elapsed time. Live provider availability and production frontend build still require deployment verification. Existing Render settings unchanged.

## v0.15 read-only native readiness
Trade and Connections display primary Velocity oracle snapshots, slot lag and raw market margin ratios converted using SDK precision. Wallet lookup checks subaccount 0 ownership and public dUSDT token balances, not deposited collateral. No signing, faucet, initialization or execution. The 150-slot threshold is a display heuristic, not protocol validity. Live SDK compatibility needs Render verification.

## v0.17 — session recovery and private journal auto-save
Apply `supabase/004_journal_revision.sql` in the existing Supabase project before deploying. It adds a server-generated UUID revision to each journal write without replacing any stored payload or disabling existing RLS. No new credentials. In Privacy & Trust, restore an existing backup first, then enable auto-save. The current signed-in session saves changed plans and execution records after one second; simultaneous edits or a cloud deletion pause saving. Export local records before restoring after a conflict. Manual save is an explicit replacement, manual deletion pauses auto-save, and clearing local records pauses sync without deleting cloud data. Wait for saved status before leaving. Open paper positions, rules and reflections are still not synchronized. Auto-save opt-in is session-scoped, not remembered on reload. There is no background process while LEDGER is closed.

Authenticated backend calls retry one 401 after a shared session refresh, and refuse to retry across accounts. Lantern now requests concise coaching and receives only aggregate statistics and an incomplete-record count; an absent exit is unknown, and exits must never be blocked. Connected trading accepts normalized JSON upload with validation and explicit import; no broker API or independently verified external fills. Mobile CSS changes are unverified on physical devices. Native Velocity signing is still disabled pending fresh oracle availability.

### Deployment verification
1. Run migration 004 with RLS retained. Confirm `revision` exists and all four owner-only policies remain present.
2. Push the patch. Verify `/health` returns version 0.17.0 and load Trade while signed in. Revisit after access-token expiry; failed authentication should retry once.
3. Restore a journal, enable auto-save, create a new plan, wait for saved status, then restore on another device. Test two clients with the same baseline: a later conflicting write should pause auto-save. Verify deletion on one client cannot be silently reversed by a stale writer.
4. Run `supabase/verify_journal_security.sql` to inspect configuration; additionally use two actual non-admin accounts to attempt direct reads, updates, inserts and deletes against each other's user IDs. A normal dashboard/admin SQL query bypasses RLS and is not an isolation proof. Do not expose access tokens in screenshots. Verify same-user operations still work.
5. Verify Lantern response length and exit handling; test file upload with a valid normalized JSON file and a duplicate or malformed record. Live tests still required.

## v0.17.1 — paper account persistence hotfix

Apply the patch over v0.17 and redeploy the frontend. No SQL migration or environment changes are required: the existing private JSONB journal and revision token are reused. A signed-in user's plans, executions and simulated paper account are backed up in account-scoped sessionStorage after changes and restored on refresh in the same tab. Explicit sign-out clears that user's browser-session backup. Do not treat browser storage as encrypted or tamper-proof. Save or enable cloud sync to restore on another device or after closing the tab; cloud auto-save remains opt-in per application session and manual restore still requires confirmation. Cloud backups now include the simulated balance, positions, partial closes and events. Legacy backups without a paper account cannot silently erase a nonempty local paper account. Old positions already lost before the patch cannot be reconstructed. The existing journal size limit and revision checks remain in force. Guard rules and reflections are not included in the cloud journal. Stops are simulated only when scenario quotes are applied, not while the app is closed.

Test: open a disposable paper position, refresh, verify its remaining size and equity, save the journal, restore on another device, then partially close and refresh again. Verify account B cannot see account A's backup. Full live browser and production build testing remain pending.

## v0.17.2 — Account-wide paper journal synchronization
Signed-in workspaces automatically check the private journal on load and enable saving unless explicitly paused. A fresh device restores existing plans, executions and the full simulated paper account. While visible, a clean workspace checks for remote revisions every five seconds and on focus. Local mutations are saved after a one-second debounce, using the existing server revision compare-and-swap. Divergent unsaved records are never automatically overwritten: export them and explicitly choose restore or save in Privacy & Trust. On upgrade, a device with local records that differ from an existing cloud snapshot requires this explicit resolution. A remote deletion pauses synchronization and retains the local recovery copy. Explicit pause/delete/clear stays paused within the browser tab across refresh. Existing SQL migration 004 is required; no new migration. Rules and reflections remain local. This is paper trading only; native execution is disabled. Live multi-device testing is required.


## v0.17.3: Realtime account synchronization

Run `supabase/005_journal_realtime.sql` in the existing Supabase project before deploying. It enables RLS and adds only `public.preview_journal` to the Realtime publication if necessary. Existing authenticated user-specific policies and the revision trigger from migrations 003/004 remain in place. No new API secrets.

For v0.34, apply `supabase/006_behavioral_ledger.sql` before deploying the new frontend and coaching API. It expands the private journal's storage limit and adds the authenticated aggregate endpoint used by Lantern. The Journal uses the existing account revision and Realtime flow. The Privacy & Trust page controls optional mindset memory and reflection deletion.

The signed-in journal starts automatically, sends local changes without the previous one-second debounce, and uses filtered INSERT/UPDATE Postgres Changes notifications to refetch the authoritative user-owned row. A three-second reconciliation fallback plus focus/visibility checks cover missed notifications, deletes and reconnects. Notifications are not used as direct state updates. Expected revision checks prevent overwriting conflicting changes. Brief network errors retry automatically; matching server payloads acknowledge a previously committed write whose response was lost. New paper positions and plans wait for a confirmed baseline, while risk-reducing controls remain available. The UI distinguishes pending cloud changes from confirmed synchronization.

Existing v0.17.2 pause flags are retired because they could persist after an error. New explicit pauses and conflicts still require resolution. Export local records on both devices before upgrading; if an older cloud journal conflicts with an unsaved local position, choose the correct copy after reviewing backups. No automatic conflict merge or offline atomic execution is promised. This is a simulated account, not verified native trading. Network latency, concurrent edits and background-tab suspension can delay updates. The browser needs a working Realtime connection and RLS policies.

Live acceptance: open the same account in two active devices, check both show Cloud synced, open a paper position on A, observe it on B without refreshing or restoring, reduce/close on B and observe A, reload either device, then confirm a different account cannot see the position. Test reconnect and concurrent edits separately. If a journal is deliberately deleted, other devices detect it through reconciliation rather than subscribing to DELETE events.

## v0.17.4 — Cloud-first account transactions

Update all devices to v0.17.4 before trading; old clients still use the retired snapshot writer. Requires the existing 003/004/005 Supabase migrations (no new SQL). On sign-in the cloud row is the authoritative journal. Older browser-only records that differ from the last confirmed baseline are retained as a separate recovery copy, accessible in Privacy & Trust. Recovery can populate an empty account only; it cannot overwrite existing cloud trades. Keep an export if it matters. The old persistent auto-save pause flags are no longer used. Signed-in plan commits, paper trade actions and external imports read the latest row, apply the specific action, write using revision compare-and-swap, and retry collisions. Recent operation IDs protect against duplicate writes after lost acknowledgements. Realtime INSERT/UPDATE events prompt an RLS-protected read; focus and a three-second fallback also reconcile the account. No manual saves or restores are needed in normal operation. A network outage may delay or prevent cloud confirmation; do not repeatedly submit an ambiguous operation. Close/reduce controls no longer depend on the selected plan; they require an explicit simulated exit price and cloud connectivity for signed-in accounts. One committed plan remains single-use: select an unused plan or explicitly recommit a previous setup with a new ID. Rules and recovery settings remain local to the device. This is a paper trading preview, not a real execution engine.

Live acceptance: hard refresh both devices to v0.17.4; check account status; commit a plan on PC; confirm it appears on phone; open once; check both devices' position counts; reduce on phone; check PC quantity and balance; close; verify both devices and refresh. Test two different plans concurrently, and ensure submitting the same plan twice creates only one position. Test lost connectivity, recovery and logout with a disposable account. Do not delete cloud data to fix sync.

## v0.18 live simulated account valuation
The Trade terminal subscribes to Coinbase Exchange's public BTC-USD, ETH-USD and SOL-USD ticker and heartbeat channels. Display values refresh once per second, reconnect with bounded backoff, and reject quotes older than 30 seconds. Equity is realized balance plus unrealized P&L on remaining quantities. Used margin uses entry notional divided by leverage; available margin is an illustrative equity-minus-used-margin estimate, not a broker liquidation or buying-power calculation. Missing quotes suppress aggregate valuation instead of silently substituting entry prices. No tick writes to Supabase; v0.17.4 cloud actions still determine positions and realized balance. Manual scenario fills and stops remain manual; the current reference price can be copied into the entry/exit field explicitly. No automatic order execution, liquidation, fees or funding. Coinbase spot is not a Velocity execution price. No migration or new dependencies. Validate on two active devices and check disconnect/stale behavior before release.

## Lantern conversations and Eclipse integration

Lantern now has an optional free-text conversation panel and Eclipse uses the same coach and recorded behavioral counts. The original Overview and navigation are unchanged. The coach sends only the explicitly entered question, up to three recent turns, aggregate execution evidence and (when separately enabled) consent-checked mindset counts to the existing AI backend. Saved turns use the existing five-record coaching cache and may be resumed from either page. Journal records voluntary recovery transitions using the existing transaction flow. No external trade blocking or new database migration is introduced. Redeploy both frontend and backend; configure the existing Groq credentials and Supabase environment as before. No new dependencies. 149 Node tests passed, including a mocked authenticated conversation endpoint; production Vite build and live provider/browser tests are unverified (Vite not installed in the authoring environment).
