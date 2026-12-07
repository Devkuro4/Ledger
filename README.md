# Ledger guided onboarding patch
Apply to the current GitHub main source from the repository root:

`python /path/to/ledger-onboarding-patch/apply-onboarding.py .`

Then run `npm ci`, `npm test`, and `npm run build` before deployment. Inspect `git diff`.

The patch moves the tour into AppShell's existing in-flow walkthrough slot and uses a monochrome glow on real controls. New paper positions (not pre-existing positions) advance the tutorial to close, then the same execution is selected in Mirror and Replay. Users can skip or minimize. The existing scripted practice remains available as a fallback and remains unchanged. No native trades, no automatic orders, and no changes to risk rules. Review on desktop and mobile, including live quote unavailable, guard block, and close after stop. This patch has not been browser-tested or built against the live GitHub checkout; branch creation was denied and network cloning unavailable.
