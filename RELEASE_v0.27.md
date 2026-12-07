# LEDGER v0.27 — Visual Intelligence
Apply over v0.26 (changed files only). No dependencies, database migrations, keys or native execution changes.

- Commit: live price-level blueprint, entry band, risk/reward geometry and quote-currency calculations.
- Guard: rotatable layered shield and selectable saved rule limits; not a live risk-utilization gauge.
- Mirror: selectable four-axis fingerprint; unknown evidence is not rendered as zero.
- Replay: recorded commitment, opening and reduction/exit events, play/pause, scrub and step controls. Imported executions remain user-reported. No invented candles, interpolation or historical price reconstruction.
- Lantern: CSS orb responds to coaching request status; existing consent and topic workflow retained.
- Progress: selectable and tiltable 14-day evidence landscape, weekly score comparison and rest-day indicators. Bar height is record count, not trading quality; no daily quota.
- Eclipse: monochrome eclipse, review countdown and checklist progress; no automatic recovery exit.
- Connections: journal source network and counts; not live connectivity or verified fills.

SVG and CSS perspective effects instead of WebGL/Three.js for lower resource use. Theme variables follow the existing dark/light preference; chart customizations are untouched. Reduced-motion preference disables decorative animation and transitions. Replay playback requires explicit action.

Testing: 115/115 Node tests (four new model tests); 35 TS/TSX source files parsed; strict type check of visual model passed. Full production build blocked by missing vite/client types (dependencies not installed). Browser layout, full frontend type checking and live deployment not verified.

After extracting, run npm.cmd test, npm.cmd run build, npm.cmd run dev. Check both themes and mobile width. Use valid and invalid plan ranges, paper partial reductions, imported records, empty journal, Guard rule selector, reduced motion and Eclipse review expiry. Never infer missing historical price or connection evidence.
