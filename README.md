# Ledger responsive UI polish — v3

This is a small update package for https://github.com/Devkuro4/Ledger.
It includes the earlier Overview polish plus Trade, Journal and Lantern improvements.

## Apply

1. Back up any local changes to `src/main.tsx` and `src/components/refine.css`.
2. Copy the included `src/components/refine.css` into your Ledger repository, replacing the previous version.
3. If your `src/main.tsx` already imports `./components/refine.css` last, leave it unchanged. Otherwise add that import after `./components/mobile-workspace.css`. The included `src/main.tsx` is provided for an unchanged current repository.
4. Run your normal build, then commit and push the changes in your GitHub repository.

No dependencies or environment changes are required. This ZIP is not the full app. No changes have been pushed to GitHub.

## Changes

- Phone More menu: opens as a bottom sheet with a grab handle, large icon tiles, a highlighted current page, a tidy account card and pill-style shortcuts; the More tab shows as active while open or on pages only reachable from it. Desktop menu unchanged.

- Trade: consistent chart, watchlist and order-ticket surfaces; compact interval and order-mode controls; aligned fields; clearer sizing; no sticky submit button covering order content on phones.
- Journal: compact session/calendar disclosures, aligned filters, consistent record rows, full-width annotations and improved phone controls.
- Lantern: framed conversation with consistent spacing, readable suggestions, composer and consent options, plus quieter supporting-coaching typography.
- Existing colors, light/dark themes, navigation, paper trading rules, privacy and AI consent behavior remain unchanged. Print-only styles remain untouched by the new screen-only rules.

## Verification

- Production Vite build passed. Existing bundle-size advisory remains.
- 22 existing relevant tests passed: direct-paper, behavioral-ledger, chat-plan, lantern-conversation, mobile-workspace.
- Compared all three pages at 1440×1000, 820×1180, 390×844 and 320×740, in dark and light modes; no page-width overflow or browser JavaScript errors were observed.
- Exercised direct/commitment ticket switching and real input values; searched populated journal records, saved annotations and bookmarks, checked the readback, empty results and calendar; exercised Lantern suggestions, consent gating, the deterministic editable-plan response, new conversation, supporting trades and topics.
- Inspected screenshots of all device/theme combinations and interaction states.

Limitations: UI flows were tested in Ledger's populated local-preview workspace, not a signed-in Cloud account. Live AI-provider replies and signed-in synchronization were not verified; no AI provider credentials were configured or changed. Three legacy assertions in `trade-ui-fixes.test.mjs` fail identically on the untouched GitHub source (obsolete sidebar/KPI/modal markup expectations); this update does not change those files or assertions. Market service availability/history is separate from this style update.
