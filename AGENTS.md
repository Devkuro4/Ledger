# UI architecture

- Keep redesigned workspace visual roles in `src/styles.css` and use its semantic tokens, so dark and light themes stay consistent.
- Use `WorkspaceButton` for redesigned navigation and tools, so interaction controls share a stable base.
- Preserve existing account, trading, coaching, recovery, and service modules when changing presentation, so UI work does not alter financial or access behavior.
