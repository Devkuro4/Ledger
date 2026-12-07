# Direct-order correction

Direct paper trading does not depend on a saved commitment, including when a previously stored require-plan preference is enabled. The preference is now described as an external-review flag. Other strict risk/timing rules, collateral checks and Eclipse entry pauses remain in force. Direct executions remain unplanned in Journal.

The direct ticket suggests a small affordable fractional quantity for the selected asset, permits manual simulated fills when the live mark is unavailable, and explicitly acknowledges Coach warnings through the order action without requiring a separate checkbox. Normal Trade navigation defaults to direct mode; explicitly opening a commitment retains that selected setup.

Verification: 205 JavaScript/TypeScript tests and 8 Python tests passed. Syntax-only transpilation of five changed TS/TSX files produced no diagnostics. Full typecheck, build and browser testing were not performed because project dependencies are not installed. No visual assets or CSS were changed.
