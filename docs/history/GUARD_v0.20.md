# LEDGER v0.20 — Guard
Apply on top of v0.19. No new dependency or migration. Existing signed-in accounts use the same private revision-checked journal. Open Guard and save your rules; old browser-only settings were not synchronized, so re-enter them if needed. Reload all old LEDGER tabs and devices after deployment: earlier clients do not preserve the new optional Guard field. Local previews retain valid previous settings.

- Observer permits and logs evaluated warnings; Coach requires acknowledgement of the current warning set; Strict records and rejects noncompliant entry attempts.
- Rule revisions, decision history and commitment expiry are stored in the journal. A stale settings version cannot overwrite a newer constitution. Entry attempts are reevaluated using the latest cloud state.
- Strict lock can be set for 1–168 hours; no loosening until expiry; tightening permitted. Optional cooldown follows any simulated reduction/close and rest days use UTC. Existing daily-loss calculation is gross realized loss divided by current realized paper balance; no real protocol fees or funding included.
- Exits and reductions do not go through Guard entry checks. Paper trading still requires a committed plan regardless of the optional require-plan rule. Eclipse remains local; external execution restrictions remain advisory. Native untouched.
- History limits: 100 rule revisions and 500 entry decisions. Existing journal size limit still applies. Decisions are recorded for evaluated entry attempts, not every invalid form submission. Rule versions are application-enforced, not immutable or tamper-proof against direct database edits, old app versions or deletion. Full external trade rule evaluation, server-side enforcement and live execution are not included.

## Deploy and verify
Extract into repository root, run npm.cmd test and npm.cmd run build, then push. Refresh both devices. Save Strict on device A; confirm device B reflects it, attempt an over-leverage paper entry, check rejection in Guard, then verify a previously opened position still closes. Test Coach acknowledgment and commitment expiry. Do not use actual funds.
