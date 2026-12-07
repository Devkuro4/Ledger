# LEDGER — Seamless behavioral integration

Baseline: original Ledger-main (2).zip, not the previous redesign. Overview, navigation and all CSS preserved unchanged.

Shared deterministic behavior signal: same-source/account preceding recorded closed loss, rapid re-entry within 15 minutes, and larger same-market size (not risk). Existing Journal, Mirror, Replay, Lantern, Progress and Eclipse display this evidence; the existing entry ticket gives advisory reminders, not additional entry blocks. No new input, dependency, database migration or layout. Existing consent applies to aggregate coaching. External records remain user-reported. No inference of emotions or motives.

Regression tests: 144 passed. Production build unavailable because Vite dependencies are not installed in authoring environment. Live UI, auth and synchronization not verified. No native execution changes.

Changed files:
- server.ts
- server/api.mjs
- src/behavior-signals.ts
- src/behavioral-ledger.ts
- src/components/LanternPage.tsx
- src/components/MirrorReplayPages.tsx
- src/components/ProgressEclipsePages.tsx
- src/components/TerminalPage.tsx
- src/review-model.ts
- tests/behavior-signals.test.ts
