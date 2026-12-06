# LEDGER 0.35.0 — audit remediation and release verification

## Current source verification
- `npm test`: 192 passed, 0 failed (Node 22.16.0).
- `python -m unittest discover -s tools -p 'test_*.py'`: 8 passed.
- `npm run lint`: blocked by incomplete dependency installation (`TS2688: Cannot find type definition file for 'vite/client'`). The unused PersonalGoals component with the reported seven type errors was removed; a clean full typecheck is still required.
- `npm run build`: blocked by missing Vite executable (`vite: not found`). Dependency installation timed out in this environment. The previous external audit reported a successful build of the pre-fix source; that result is not a build verification of this release.
- Live browser, deployment, AI, wallet, Phoenix, Supabase RLS and cross-device tests have not been independently run against this revision.

## Remediations
- Point entries with equal bounds permit +/-0.5% fills. Explicit nonzero ranges are unchanged. Guard still checks the committed risk cap and actual fill. A favorable fill is not a guarantee of eligibility under other rules.
- Pre-fill ticket from the selected plan, consistent effective fill for evaluation and execution, explanations for disabled entries, and missing-plan guidance. The live spot preset does not override Guard.
- Blank initial commitment prices, explicit live spot entry preset, and separate price input label and preset button.
- Empty new paper accounts (USD 1,000), Coach by default, local browser persistence, no seeded records in the ordinary new-workspace path. Local preview persistence is same-browser/same-origin, not a synchronized concurrent multi-tab or cross-device account.
- Unused goals UI removed, expiry relabeled, non-production public concept assets removed, remote font imports removed, optional backend credentials isolated, coaching documentation aligned with Groq, package metadata updated, old notes archived.
- Desktop rail labels and all destinations, improved minimum control sizes, shorter narrow chart labels, stronger shared muted text colors, and Mini Lantern placed in terminal document flow instead of covering controls. These changes require a visual desktop/mobile regression pass; no claim of full WCAG conformance.
- Retain recent 24h quote statistics when a ticker omits them; unavailable quote loading text improved. Intermittent cold-load 404 from prior audit was not reproduced or resolved.

## Deployment gate
Run npm ci, npm run lint, npm run build, and npm test on the target environment. Verify signed-in account isolation and RLS, session refresh, live coaching, browser flows, and the complete paper trade cycle on the deployed frontend/backend. Paper trading only; no native execution or simulated on-chain fees/funding/liquidation. See SUBMISSION.md. Paper-only track eligibility is not confirmed.
