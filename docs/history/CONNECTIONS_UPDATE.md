# Connections update
Cumulative source based on LEDGER_UI_Functionality_Complete.zip. The rest of the UI and all original source files are retained.
- Connections has visible source selectors, source-specific details, real imported-record and account counts, and an explicit latest recorded close (not a fabricated sync time).
- CSV/JSON imports preserve existing validation and duplicate handling. Draft changes cancel stale file reads, import submission is locked, and example data is no longer one click away from being recorded as a trade.
- Optional MT5 demo snapshot importer is accessible again; requires local Python watcher and folder access. It runs only while the MetaTrader source is selected on Connections. Manual import remains available. Devnet wallet lookup and transaction receipts are read-only.
- 174 automated tests passed (including two source-level regression checks). Both changed TSX files parsed without syntax errors. Vite production build unavailable: dependencies not installed. No live broker, wallet, browser or backend tests were performed.
