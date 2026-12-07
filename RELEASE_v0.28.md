# LEDGER v0.28 — Deep workspace redesign
Apply this changed-file archive over v0.27. Existing domain logic, database schemas, account synchronization, AI request boundaries and wallet permissions are unchanged.

## UI changes
- Landing: monochrome product preview with a clearly labeled illustrative trade blueprint, rather than an empty placeholder.
- Navigation: desktop rail switches workspace groups; secondary navigation shows contextual pages. Mobile retains all pages in a horizontally scrollable menu.
- Overview: full-width balance history chart, actual recorded-fill range controls, account summary, watchlist and activity sections. No fabricated benchmark or balances.
- Trade: compact account strip, chart toolbar, line/area/candle modes, independent chart colors, structured plan ticket, explicit Guard state and expandable position rows. The native order book is not simulated or fabricated.
- Commit: grouped instrument, execution and exposure controls, live blueprint alongside the form, clear plan actions and existing saved-plan history.
- Guard: risk shield and grouped constitution settings side by side, with existing versioned rule and decision history.
- Mirror/Replay: source-filtered selectable execution journal with one focused review. The per-trade simulated Discipline Gap appears within the selected Replay, not a series of duplicate cards. External records remain user-reported.
- Lantern: evidence profile next to the coaching output, existing topic selection, explicit consent, and saved review controls. No unsupported free-form conversation.
- Progress: landscape alongside evidence and weekly metrics. Eclipse: recovery visualization alongside the private reflection and checklist. Connections: import format guidance collapsible, clearer file and JSON controls.
- Shared: compact type scale, spacing, neutral controls, responsive workspace layouts, keyboard focus and preserved reduced-motion styles.

## Verification
115/115 existing TS and MJS automated tests passed. All 35 TS/TSX files parsed without syntax diagnostics. No new automated UI tests. The production build was attempted but failed because Vite types/dependencies are absent. An npm install attempt failed with EAI_AGAIN (registry DNS). No rendered browser comparison or device testing was possible. This release is a source-level redesign, not a verified pixel-perfect implementation.

## Local verification checklist
1. Apply archive over v0.27. Run npm.cmd test, npm.cmd run build, npm.cmd run dev.
2. Inspect desktop (1440, 1280), tablet (768), mobile (390) in both themes. Check nav rail, collapsed nav, readable chart labels, scroll and focus order.
3. Open a committed paper plan, exercise Guard warnings, change chart mode and colors, reduce/close a paper position.
4. Filter execution source and select records in Mirror/Replay. Confirm playback and Discipline Gap refer to the selected record only.
5. Check plan edits, rule saves, coaching consent/cache, reflection saves and cross-device synchronization using your own test account.
6. No new migrations or environment variables. Do not push if the build or smoke tests fail.
