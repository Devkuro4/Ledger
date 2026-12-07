# Ledger — submission polish (paper trading)
Apply to the current Ledger GitHub checkout, not an old archive. Commit/back up any local edits first. Extract this complete patch and run `python repair.py /path/to/Ledger` (or `python repair.py .` from the repo root). The installer updates existing source files; it does not deploy or submit anything. Includes the earlier onboarding, favicon, compact positions and drawing-tool updates.

## Latest changes
- Workspace-level TP/SL monitoring from the existing shared live reference feed; each eligible position is checked, including direct and committed positions. The existing transaction engine records the exit and updates paper equity/journal. Only fresh observed quotes at or after entry qualify. Fills use the observed quote, not a guaranteed exact trigger price.
- Entry/exit arrow markers instead of permanent fill text on terminal and both replay chart variants. Native SVG tooltip retains the reason and price. Touch tooltip availability depends on the browser.
- Eclipse starts with a full-width breathing exercise, explicit Start/End controls and 4-second inhale/6-second exhale. Recovery remains voluntary.

## Verification and limitations
216 tests passed on a local integration fixture with the previous patches; seven changed TypeScript/TSX files passed syntax transpilation. This is not a full build or browser test of current GitHub main. Vite dependencies were unavailable, and the container cannot reach GitHub directly. GitHub has not been modified. Client-side quote monitoring works only while a hydrated Ledger workspace is running; the existing feed samples the latest quote approximately once per second, so short-lived price crossings can be missed. Mainnet execution is not included.

## Release gate
1. Run `npm ci`, `npm test`, `npm run lint`, `npm run build` in the actual repo.
2. Launch and check sign-in, onboarding, chart tools, favicon, Eclipse breathing and multiple positions on desktop/mobile.
3. Open a direct and a committed paper position; verify a fresh observed quote reaching SL/TP closes it and Journal/Replay/Progress reflect the exit. Repeat from another page and with two devices. Verify paper mode is clearly labeled and no real funds are used.
4. Commit, push, confirm deployment, then submit the live URL and repo with a short demo. Do not claim production Solana execution.
