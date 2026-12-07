# LEDGER — Discipline-first complete source release

This archive contains the complete updated source code, based on the uploaded Ledger-main (2).zip (commit b910647541e713e90d87fdc4dba75c8986949a47), with all 28 cumulative changes already applied. No patch installer is needed.

## Run locally

Extract the archive, open the directory containing package.json, use Node 22.16+ and run `npm ci`, `npm run lint`, `npm test`, `npm run build`, and `npm run dev`. Configure environment variables from the existing .env.example; use your existing Supabase account and backend. Never commit secrets.

## Complete-source verification (December 6, 2026)

- Installer preflight and application succeeded on the uploaded source (28 files).
- Full Node test suite: 159 passed, zero failed.
- Full Python unittest discovery: eight passed, zero failed.
- Full lint/build could not run: vite/client and Vite are not installed, and offline npm ci failed because ws is not cached. No browser, live AI, real MT5 or production security tests were run.
- Existing database migration 006 still required if not applied; no new migration. See below for MT5 and optional account-deletion configuration.

The rest of this release note retains details and earlier isolated verification history for reference.

## What this release changes

- Home: discipline and voluntary daily session actions lead; the existing portfolio dashboard remains collapsed below. Flat equity uses a flat reference, not an illustrative rising line. UTC day filtering agrees with the Journal.
- Session flow: start/end, optional check-in, session intentions and end reflections. The existing revision-checked annotation actions store intentions and reflections with the original session records (`session:<id>` and `end:<id>`). No mandatory check-in or trading action. Local preview and signed-in persistence follow existing App logic.
- Journal: clearer purpose, quick today/all-date controls, existing calendar, daily reports, filters, corrections and export controls retained.
- Commit: rationale and skip conditions emphasized; default mood is blank, including when reusing a plan.
- Guard: personal boundaries emphasized, latest recorded decision shown; optional pre-entry advisory appears in the paper trading ticket using the latest relevant same-day self-report. It never changes the existing Guard evaluation or restricts exits. The current code does not monitor external apps.
- Mirror: descriptive stress groups using earlier check-ins explicitly linked to recorded session windows. At least three assessed executions per group before displaying an average; unknown/ambiguous evidence stays unresolved unless a confirmed risk violation exists. No causal or clinical claim.
- Replay: full-session event selection, chronological scrubber, previous/next, and private context toggle. Session-window timestamps are not proof of event causation. Existing chart-based trade replay preserved.
- Lantern: local guided focus suggestions from existing records, optional save into session intentions, consent-aware existing aggregate AI review preserved. Journal reflections and goal notes are not automatically transmitted to AI. Free-form questions and resumed recent conversation are sent only after explicit user consent. Evicted, previously saved AI reviews are retained in Journal as private coaching archive events; recent review annotations follow the review when cache indices change. Editing/deleting mindset, turning off memory or clearing saved coaching removes archived coaching and associated coaching annotations. Old records that were already evicted before this patch cannot be reconstructed.
- Progress: comparable UTC session-count periods, not volume-based rewards. Existing discipline trends, daily reports and rest-day handling preserved.
- Eclipse: personal evidence and latest voluntary self-report, alongside existing voluntary recovery flow.
- No native execution, autonomous trading or new frontend dependencies introduced. Optional account deletion requires a backend-only service-role credential, described below; no additional schema migration is required. Prior Supabase migration `006_behavioral_ledger.sql` is still required for the existing behavioral feature if not yet applied. The existing journal's 1 MiB cap remains; unlimited history is not promised. Update every client before using the coaching archive because older decoders do not accept the new coaching event kind.

## Verification actually performed

- 42 original-source anchors checked against 11 files fetched from GitHub main; each occurred exactly once. Overview footer checked too. Two internally generated replacement anchors are derived from Phase 1 transforms.
- Eight new standalone domain tests passed on Node 22.16.0 (session time windows, chronological events, no future check-in attribution, sample thresholds, UTC periods, advisory recency, coaching archive and annotation remapping/deletion).
- Strict TypeScript check for the pure evidence module passed; TS/TSX syntax transpilation for the three new/updated source modules passed.
- Installer JavaScript syntax check passed. Full application lint/build, pre-existing regression suite, actual browser UI, live cloud synchronization, two-user RLS checks, AI provider connectivity and deployment have NOT been run in this environment. No claim of completed production readiness.

## Acceptance checklist before deployment

1. On the same account from two devices, start a session, record an optional check-in and intention, then end and reflect without executing a trade. Verify records persist, show on both devices and survive refresh. Confirm unrelated accounts cannot read them.
2. Test a session with a simulated execution. Inspect Mirror group coverage, then scrub the corresponding session in Replay. Verify no future check-in is attributed; private notes remain hidden until revealed.
3. Check a high-stress/low-energy self-report produces only a voluntary warning. Verify all existing Guard modes and risk-reducing exits, including Eclipse, still work. No readiness block is introduced.
4. Verify Lantern with and without AI consent. Save a local focus, then verify six distinct saved reviews leave older reviews in Journal. Disable memory or clear coaching and confirm archive and coaching notes disappear. Test edit/delete check-in too. Check default exports exclude private records; opt in only if desired.
5. Inspect mobile and desktop light/dark views, empty records, timezone boundaries, error states, failed cloud writes, and concurrent note updates. Verify a different user cannot read/write another journal. Check the 1 MiB limit and export records before reaching it.
6. Run lint/test/build and inspect browser console before pushing. Native trading remains paused; no verified protocol fills were added. The MT5 demo bridge below is limited to the connection screen while open.

## Completion features and setup

### Lantern conversations
Open Lantern, enter a free-form question (up to 700 characters), and explicitly agree to send the question, up to three recent turns and aggregate execution evidence to the configured provider. No private goal or reflection text is sent automatically. Optional mindset counts remain controlled by the existing memory consent and server RPC. The new endpoint behavior accepts a question without prior trades; it must disclose insufficient evidence. Existing review topics remain unchanged. Enable the separate “Save” checkbox to retain each question and answer privately in Journal; recent saved turns can be resumed manually. The archive retains evicted turns through the earlier coaching retention logic, subject to the existing 1 MiB journal limit. The current chat is page-local and can be cleared; saved turns are removed using existing Lantern memory deletion. Provider-generated answers remain advisory and must be reviewed.

### Personal goals
Use Journal or Progress to create a goal, change its active/paused/completed status, add an optional reflection, inspect history, and delete the goal. These records are synced through the existing revision-aware journal mutation. Conflicting updates are rejected; a goal has up to 100 status entries and the journal supports up to 100 goals, subject to storage limits. Goal records are private by default and excluded from ordinary exports. Clear-reflections removes structured goals too; onboarding profile goals are managed separately.

### MT5 demo automatic synchronization (Windows)
1. Open a signed-in **demo** MetaTrader 5 terminal on the same computer. Use a stable private account alias matching the Commit records. Install the official Python package: `py -m pip install MetaTrader5`.
2. From the repository, run:
   ```powershell
   py tools/mt5_watch.py --account demo-account --folder "$HOME\Documents\LedgerSync" --days 7 --interval 30
   ```
3. Open Ledger Connections in a secure Chrome/Edge desktop browser. Enter the same alias, select the output folder, and start automatic import. The page reads `ledger-mt5-sync.json` every 15 seconds, rejects stale/oversized snapshots and invokes the existing idempotent cloud import. The watcher replaces its snapshot atomically; it stops if the terminal account changes, becomes real-money, or returns incomplete data. Supported completed positions only. Previously imported records are not removed when they age out of the snapshot. Conflicting duplicates pause the import attempt and are not overwritten.
4. Keep the watcher and Connections page open; closing the page, signing out, or pressing Stop ends browser polling. This is local read-only automation, not a hosted broker connection, not MT4, and not a background server process. No account login or password is sent to Ledger, no order APIs are called, and imported history remains user-reported. Manual imports still work. Protect the snapshot folder because it contains financial records. Stop the watcher with Ctrl+C and delete the local snapshot when no longer needed.

### Permanent account deletion (optional backend setup)
The endpoint validates the existing authenticated access token, requires the exact user ID and typed confirmation, applies a per-user quota, and invokes only that user's Supabase Admin deletion. Both Render's `server/api.mjs` and the Express dev server receive the route. It is disabled by default. Review the deployed database schema, foreign keys, object storage and backups. The inspected migrations 001, 002 and 003 use cascading owner FKs to `auth.users`. Set `SUPABASE_SERVICE_ROLE_KEY` **only in the backend service environment** if you intentionally enable this capability. Never use a `VITE_` prefix, paste the key into browser code, or commit it. Do not enable until a disposable account has passed the acceptance checks. A successful auth deletion cascades database rows linked by the inspected schema; prior downloads, provider logs, backups, and any later tables lacking cascades are outside this guarantee. If the server returns an error, the UI does not claim deletion. The app clears known local journal caches and signs out after a confirmed response.

### Release verification
- 19 JavaScript tests passed (eight prior discipline tests + eleven completion tests). Five MT5 watcher fixture tests passed. Strict TypeScript checks passed for the two pure domain modules; seven source modules passed TS/TSX syntax transpilation. Installer syntax passed. These are isolated checks, not a full application build.
- 25 new source anchors were individually verified against current GitHub main in addition to the earlier 42. Further anchors use previously inspected source or generated replacements. The installer performs its own fail-closed check on every replacement. No complete production clone or build was possible here due to GitHub DNS failure, missing npm dependencies, and GitHub write permission denial.
- On a disposable account test: create goals and sessions, save/reload/resume a chat with consent, deny consent, simulate provider failure, clear memory, verify default exports exclude private content; check goal conflicts across two devices. Test MT5 with one closed position, another open, duplicate snapshots, account switch, and disconnect. Test account deletion in a disposable project: unauthenticated and mismatched targets must fail, the signed-in user alone can confirm deletion, the account cannot sign back in, associated journal/profile rows disappear, and another user's rows remain intact. Do not test with the real account first. Verify RLS, deployment environment and server logs without exposing keys.
- Run the full existing `npm.cmd run lint`, `npm.cmd test`, `npm.cmd run build`, and `py -m unittest discover -s tools -p "test_mt5*.py"` locally. Inspect mobile and desktop UI, actual AI connectivity, browser folder permissions and cross-device sync before deployment.

## Remaining limitations
Live integration and full production security verification remain open. Verified on-chain fills and native trading remain deferred. MT5 automatic sync is browser-local demo-only and requires explicit folder permission; always-on broker/cloud ingestion is not included. Actual account deletion requires backend configuration and validation of cascades/retention in the deployed project. The full production build and lint remain blocked by missing npm dependencies; the existing regression suite was run successfully on the complete source. Previously discarded coaching records cannot be recovered. The project is not certified for real-money trading.
