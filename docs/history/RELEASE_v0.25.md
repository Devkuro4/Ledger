# LEDGER v0.25 cumulative update (v0.19–v0.25)

Apply over the existing **v0.18, v0.19 or v0.20** LEDGER repository, not into an empty directory. The archive includes the previous Commit and Guard changed files plus the new changes; native execution remains disabled. No new environment variables, Supabase migration, or paid provider are required. Existing API must redeploy for the receipt lookup and expanded coaching context.

## What is included

- **v0.19 / Commit and v0.20 / Guard:** prior plan lifecycle, reusable setups, Guard rules, cloud revisions and history. Preserved as part of this cumulative patch.
- **v0.21 / Connected trading:** normalized CSV and JSON import with duplicate detection, source references, signed fees/funding and currency; optional reported opening stop/equity/multiplier; Windows MT5 demo-history exporter; Devnet transaction receipt check. Manual import remains user-reported. Transaction confirmation is not verification of a trade fill or wallet ownership. Continuous external broker sync and Solana protocol-specific fill decoding are not implemented.
- **v0.22 / Mirror:** audited manual external-plan correction, historical rule checks, observed rapid re-entry after recorded losses (15-minute observation window, not a diagnosis), leverage and unmatched/ambiguous counts, risk evidence, and account-wide configurable tolerance (0–5%, defaults to 0.5%). The four core checks have equal weights. Unknown checks are not treated as passes. Separate risk and Guard checks are not included in the core plan score.
- **v0.23 / Lantern:** opt-in aggregate coaching via existing Groq endpoint, five selectable review/follow-up topics, deterministic fallback, evidence profile, private goal display, bounded cache of five recent topic/evidence-specific reviews and reset. No free-form AI chat, personal raw plan transmission, trading signals or automated orders.
- **v0.24 / Replay:** planned versus actual numerical comparisons, fees/funding, timestamps, reported reference, risk estimates, existing paper fill history and eligible paper-only gross scenario Discipline Gap. External historical candlesticks and alternative execution ordering are not reconstructed. MT5 partial close prices are weighted averages; complete broker deal-level replay not available. No fabricated fills, fees, slippage or historical candles.
- **v0.25 / Progress & Eclipse:** 14-day recorded activity timeline and weekly comparison, rest-day labels from historical Guard schedule at start of day, unknown/no-record distinction, eligible streaks that reset for observed risk failures or Guard warnings, private synced recovery/reflection/checklist with optional suggested review time, and authoritative latest-journal pause of new simulated entries. No background notifications. Reductions and closing remain available at all times; external platform restrictions are advisory.

## Windows install

From the existing repository root (make sure there are no unrelated unsaved changes):

```powershell
 git status
 Expand-Archive -Path "$HOME\Downloads\LEDGER_v0.25_Cumulative.zip" -DestinationPath "." -Force
 npm.cmd test
 npm.cmd run build
```

If both pass, stage the patch and deploy:

```powershell
 git add .
 git diff --cached --stat
 git commit -m "v0.25 - Connected journal and intelligence systems"
 git push origin main
```

Refresh all signed-in devices after both Render deployments finish. Older clients may discard newer fields when writing the journal; do not continue trading from old tabs. Existing cloud journal has a 500-record/application validation limit and 256 KiB database JSONB limit; a large import can be rejected. Use smaller batches and export backups. No automatic live migration beyond existing JSON payload fields is required. Browser-only old Eclipse state that was never saved to a cloud journal cannot be restored from the cloud.

## MT5 demo export (optional)

Use a Windows machine with an already signed-in MetaTrader 5 **demo** terminal and Python compatible with the vendor MetaTrader5 package. No credentials in LEDGER or the exporter. The package is optional and not a Render dependency.

```powershell
 py -m pip install MetaTrader5
 py tools/mt5_export.py --account demo-1 --days 7 --out ledger-mt5.json
```

Use the same account alias (no colons) in your committed MT5 plans. In Connections, upload the JSON, review the data, and select Validate & import. Repeated exports can be re-imported without creating duplicate executions. Choose a different output filename on subsequent exports; the script deliberately refuses to overwrite existing files. Read-only exporter works with simple completed positions, aggregating initial fills and subsequent reductions. Open, reversal, close-by, increase-after-reduction and unsupported deal sequences are skipped. Dates are mapped from terminal epoch milliseconds to UTC; check against your broker statement. Volume is in lots, and P&L is the net of reported profit, commission, swap and fee on included deals. Broker-wide fees not linked to positions may be missing. Historical leverage and stop evidence are not inferred. The exporter is fixture-tested, not verified on a real MT5 terminal. API reference: https://www.mql5.com/en/docs/python_metatrader5/mt5historydealsget_py

CSV fields: `id,market,side,openedAt,closedAt,entry,exit,size,pnl` and optional `leverage,fees,funding,currency,reference,reportedStop,equityAtEntry,reportedMultiplier`. Use ISO 8601 dates with explicit zone; side long/short; no commas in unquoted fields. For CSV, select source and enter account alias in Connections before uploading. JSON includes `source` and `accountId`. For MT5, size should use the same lots as the commitment. Reported multiplier must convert price difference × lots to the same currency as risk limit and account equity; don't supply it when not known. For Solana, use base asset units and compatible quote-currency amounts. Never invent historical inputs. Reported stops and risk remain user-reported; fees/funding may be signed and are displayed separately, not assumed to be excluded from reported net P&L. Colons in IDs/aliases are rejected to avoid identity collisions. Raw MetaTrader HTML reports and live sync are not supported.

## Manual deployment smoke test

1. Sign in, ensure existing plans/positions and Guard settings are still present. Create and revise a paper plan, open and close it, and confirm it appears in Mirror and Replay.
2. Import a closed external record that matches two historical plans. Correct its association, supply a reason, reload, reimport the original data; verify one record and the correction history.
3. In Mirror change tolerance and check the score recalculates without changing plan or execution. Confirm unknown risk/exit evidence stays unknown.
4. In Connections check a known Devnet transaction signature. Failed or absent signatures must not show a successful receipt, and successful receipts must not mark executions as verified fills.
5. In Lantern consent to an overview and one follow-up topic; revisit them to test cached responses. Test deterministic fallback if the provider quota is exhausted. Reset saved feedback.
6. Activate Eclipse on one signed-in device; check a second refreshed device cannot open new simulated exposure, but can close an existing position. Save reflection/checklist, verify across devices, resume voluntarily.
7. Check mobile layout, Progress timeline and Privacy & Trust export/delete controls. Confirm all data is still account-scoped.

## Verification and remaining blockers

108/108 Node tests passed (92 previous + 16 new), three Python MT5 normalization fixture tests passed, core strict TypeScript and all 31 frontend TypeScript/TSX syntax checks passed. Full production build is not verified here: installed Vite/client type dependencies are missing. Real MT5 terminal, RPC, Groq and Supabase/realtime browser testing were not performed for this patch. Guard and audit enforcement are application-level, not tamper-proof. Native execution remains on hold; no live protocol signing, collateral or mainnet trading changes. This is an incremental MVP upgrade, **not full v2.1 acceptance or production readiness**. Continuous external trade sync, protocol verified fills, richer reconstruction, unconstrained personalized coaching, TradingView integration, background reminders and v0.26 security/polish remain outstanding.
