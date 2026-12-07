# Ledger mobile workspace and onboarding update

Base: Ledger-final-colors-restored.zip (the most recent complete source archive available in this session). A fresh GitHub clone could not be obtained because the environment could not resolve github.com. Merge against any newer GitHub-only changes before overwriting your working tree.

## Changes
- Trade: mobile Trade / Positions / Executions views, market selector, expanded chart mode, fixed green Long and red Short shortcuts above the shared bottom navigation. The shortcuts open the existing direct-order form with the requested direction selected; they do not execute a trade. Successfully opened paper orders switch to Positions on mobile. Saved commitments still open the commitment ticket.
- Position management: scrollable, expandable position cards; explicit close at a fresh live paper mark, with existing manual simulation and partial reductions retained; TP/SL shown in the expanded controls.
- Onboarding: in-workspace Plan / Trade / Review / Grow introduction, icon and progress indicators, pulsing highlight, compact mobile guide, and real interaction detection. The guide opens relevant mobile panels and detects actual new/closed positions before review. Users can skip, minimize or use the existing guided simulation. No separate tutorial background or fake chart has been added.
- Mobile navigation: Home, Trade, Plan, Journal, More; all existing pages remain accessible through the menu. Responsive styling tailored to Home, Commit, Guard, Mirror, Replay, Journal, Progress, Lantern and Eclipse. Existing page functionality and artwork retained. Commit form is ordered before ladder and confirmation on mobile. Eclipse begins with breathing.
- Semantic green/red trading colors retained, as are prior automatic exits, chart markers, drawing tools, favicon and plan chat logic.

## Verification
- `npm test`: 219 passed, 0 failed (216 existing plus 3 source-level mobile integration checks).
- TypeScript parser: 93 source files, 0 syntax diagnostics. This is not full type checking.
- `npm ci --offline --ignore-scripts`: blocked by missing cached `ws` dependency; `npm run build`: blocked because Vite is not installed. No production build or browser/visual verification was completed. Concept fidelity across device sizes is not certified.
- Paper mode only; mainnet is not enabled. No GitHub push or deployment was performed.

## Local verification before deployment
Run `npm ci`, `npm test`, `npm run lint`, `npm run build`, then `npm run dev` with the project's configured environment. At phone widths 360, 390 and 430px, inspect the Home/Trade/Commit/Guard/Mirror/Replay/Journal/Progress/Lantern/Eclipse views. Open and close a paper order in both directions, check TP/SL, inspect the same trade in review, test light/dark and restart the Workspace tour from More. Confirm no controls overlap the fixed navigation, and use a desktop viewport to verify the existing desktop layout.
