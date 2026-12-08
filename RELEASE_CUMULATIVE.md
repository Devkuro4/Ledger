# Ledger cumulative release candidate

Based on the supplied Ledger-main (10).zip, with its existing trading terminal preserved. This is a complete source archive, not an installer or patch. Do not deploy blindly: browser testing and production build remain outstanding.

## New changes
- Connections: unified wallet picker with Phantom/Solflare detection, desktop extension flow, mobile wallet browser links, manual address fallback and disconnect. Wallet marks are approximate vector illustrations, not verified official assets. Devnet, no transaction signatures or funds.
- Snapshots: confirmed external closed trade records, duplicate validation, optional Groq extraction with explicit consent, account-specific one-hour response cache, conservative in-memory request limits, image compression and manual fallback. The extractor deliberately leaves account alias and timestamps to the user. Model output is unverified and never automatically committed.
- Private optional compressed screenshot attachment, account-owned row-level security, viewing and deletion in Journal. A failed attachment save does not roll back an already imported trade. Sign-in required.
- Trader profile: username, display name, bio, image, cover, style, markets, experience, goal and private statistics. Username uniqueness enforced in the database. Account-only profile; no public social page.
- Score: manual exits now contribute provisional known-check scores, unplanned external imports without violation remain unresolved, and overview labels provisional evidence. Existing simulated unplanned trade scoring policy preserved. No score based on P&L alone.
- Landing and coach-message presentation updates, CSS perspective onboarding cards (not a new full WebGL walkthrough), explicit optional OrbitFlare RPC routing for production backend read-only RPC.
- CSV export formula-injection protection restored.

## Setup before deployment
1. In Supabase SQL Editor, apply `supabase/007_trader_profile.sql` and `supabase/008_snapshot_attachments.sql` after existing migrations. The profile columns are required by this frontend. Run the attachment migration only once; the policy creation is not repeatable. Verify RLS with separate test accounts before enabling attachment uploads.
2. In Render backend environment, retain existing API secrets and configure `GROQ_VISION_MODEL=qwen/qwen3.8-27b` if available in your Groq account. The render blueprint includes the model; manual entry remains available if quota or provider access fails. Do not put secrets in the frontend. Actual free-tier limits depend on account availability. `RPC_PROVIDER=helius` is the default; set `RPC_PROVIDER=orbitflare` and `ORBITFLARE_RPC_URL` for OrbitFlare. Keep existing valid Helius configuration: existing Velocity probe and provider validation still require it. The production standalone `server/api.mjs` implements the vision endpoint; the separate local Express development server does not yet implement that endpoint.
3. Install dependencies (`npm install --include=dev`), run `npm run lint`, `npm test`, `npm run build`, then test in a staging deployment with two accounts, actual wallet extensions/apps, screenshot extraction, private attachment storage, manual trade closes, cross-device sync, and mobile layouts. Do not merge/deploy to production until those checks succeed.

## Validation
- Original archive: 225 passing, 6 failing out of 231 tests.
- Updated archive: 231 passing, 5 failing out of 236 tests. New provisional-score and mocked vision tests pass. Existing CSV security test is now passing.
- Remaining baseline failures: Lantern evidence missing export; local Express RPC security source assertions; three source assertions covering terminal/mobile visuals, entry check-in/More layout, and replay/journal KPI layout. They are not resolved by this release.
- `node --check server/api.mjs` passed. Production build attempted, failed because Vite/dependencies are absent in this environment. No real provider calls, browser or Supabase migration execution. No native Mainnet order execution.
- Onboarding uses lightweight CSS 3D visuals, wallet marks are approximations, achievement/social features not complete. Wallet connection changes, image uploads, cross-device persistence and actual free-tier Groq access require live verification.
