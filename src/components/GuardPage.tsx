import React, { useState } from 'react';
import { Lock } from 'lucide-react';
import type { GuardRules, GuardState } from '../guard-model';

const MODES = [
  { value: 'observer', label: 'Observer', detail: 'Log warnings without blocking entries.' },
  { value: 'coach', label: 'Coach', detail: 'Ask for acknowledgement when an entry triggers a warning.' },
  { value: 'strict', label: 'Strict', detail: 'Block simulated entries that break your risk rules.' },
] as const;

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function GuardPage({
  state,
  busy,
  onSave,
}: {
  state: GuardState;
  busy: boolean;
  onSave: (rules: GuardRules, version: number, lockHours: number) => Promise<void>;
}) {
  const [draft, setDraft] = useState<GuardRules>(state.rules);
  const [lockHours, setLockHours] = useState(0);
  const [error, setError] = useState('');

  // Keep local form synchronized when cloud state version bumps
  React.useEffect(() => {
    setDraft(state.rules);
  }, [state.version, state.rules]);

  const locked = state.lockedUntil > Date.now();
  const recentDecisions = state.decisions.slice(-20).reverse();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await onSave(draft, state.version, lockHours);
      setLockHours(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const toggleDay = (idx: number) => {
    setDraft((old) => ({
      ...old,
      restDays: old.restDays.includes(idx)
        ? old.restDays.filter((d) => d !== idx)
        : [...old.restDays, idx].sort((a, b) => a - b),
    }));
  };

  return (
    <div className="ledger-detail-page space-y-6">
      <header className="ledger-overview-heading">
        <div>
          <h1>Guard</h1>
          <p>Set the limits for your paper trades.</p>
        </div>
      </header>
      <section className="ledger-detail-panel">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
          <div>
            <h2 className="text-sm font-semibold">Risk rules</h2>
            <p className="text-[11px] text-[var(--muted)]">
              Version {state.version} ·{' '}
              {locked ? `Strict lock until ${new Date(state.lockedUntil).toLocaleString()}` : 'No active lock'}
            </p>
          </div>
          {locked && (
            <span className="inline-flex items-center gap-1.5 text-xs font-mono text-[var(--fin-warn)]">
              <Lock className="w-3.5 h-3.5" /> Commitment Locked
            </span>
          )}
        </div>

        <form onSubmit={handleSubmit}
          onInvalid={(event) => (event.target as HTMLElement).closest('details')?.setAttribute('open', '')} className="mt-5 space-y-6 text-xs">
          {/* 01 Accountability Mode */}
          <div>
            <h3 className="text-xs font-mono uppercase tracking-[0.12em] text-[var(--muted)] mb-2">
              Accountability mode
            </h3>
            <div className="ledger-segments ledger-guard-modes" role="group" aria-label="Accountability mode">
              {MODES.map(({ value, label }) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setDraft({ ...draft, mode: value })}
                  aria-pressed={draft.mode === value}
                  className="ledger-feedback-control"
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs text-[var(--muted)]" aria-live="polite">
              {MODES.find(({ value }) => value === draft.mode)?.detail}
            </p>
          </div>

          {/* 02 Exposure Limits */}
          <div>
            <h3 className="text-xs font-mono uppercase tracking-[0.12em] text-[var(--muted)] mb-2">
              Risk limits
            </h3>
            <div className="ledger-form-grid ledger-risk-inputs">
              <label className="space-y-1">
                <span className="text-[11px] text-[var(--muted)]">Max Risk per Trade (%)</span>
                <input
                  type="number"
                  min="0.01"
                  step="any"
                  required
                  value={draft.maxRiskPct}
                  onChange={(e) => setDraft({ ...draft, maxRiskPct: Number(e.target.value) })}
                  className="w-full border border-[var(--border-strong)] bg-[var(--bg)] px-2.5 py-2 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-[var(--muted)]">Max Leverage (x)</span>
                <input
                  type="number"
                  min="1"
                  step="any"
                  required
                  value={draft.maxLeverage}
                  onChange={(e) => setDraft({ ...draft, maxLeverage: Number(e.target.value) })}
                  className="w-full border border-[var(--border-strong)] bg-[var(--bg)] px-2.5 py-2 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-[var(--muted)]">Daily Loss Limit (%)</span>
                <input
                  type="number"
                  min="0.01"
                  step="any"
                  required
                  value={draft.maxDailyLossPct}
                  onChange={(e) => setDraft({ ...draft, maxDailyLossPct: Number(e.target.value) })}
                  className="w-full border border-[var(--border-strong)] bg-[var(--bg)] px-2.5 py-2 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-[var(--muted)]">Max Trades / UTC Day</span>
                <input
                  type="number"
                  min="1"
                  step="1"
                  required
                  value={draft.maxTrades}
                  onChange={(e) => setDraft({ ...draft, maxTrades: Number(e.target.value) })}
                  className="w-full border border-[var(--border-strong)] bg-[var(--bg)] px-2.5 py-2 font-mono"
                />
              </label>
            </div>
            <label className="flex items-center gap-2 mt-3 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.requirePlan}
                onChange={(e) => setDraft({ ...draft, requirePlan: e.target.checked })}
              />
              <span>Require an active committed blueprint before simulated entry</span>
            </label>
          </div>

          <details className="ledger-more">
            <summary>Trading schedule</summary>
            <div className="space-y-4 pb-4">
              <label className="space-y-1">
                <span className="text-[11px] text-[var(--muted)]">Cooldown After Exit (min)</span>
                <input
                  type="number"
                  min="0"
                  max="1440"
                  step="1"
                  required
                  value={draft.cooldownMinutes}
                  onChange={(e) => setDraft({ ...draft, cooldownMinutes: Number(e.target.value) })}
                  className="w-full border border-[var(--border-strong)] bg-[var(--bg)] px-2.5 py-2 font-mono"
                />
              </label>
              <div>
                <h3 className="text-xs font-mono uppercase tracking-[0.12em] text-[var(--muted)] mb-2">
                  Rest days (UTC)
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {DAYS.map((day, idx) => {
                    const active = draft.restDays.includes(idx);
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => toggleDay(idx)}
                        aria-pressed={active}
                        className={`px-3 py-1.5 border font-mono text-xs cursor-pointer ${
                          active
                            ? 'border-[var(--fg)] bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                            : 'border-[var(--border)] bg-[var(--bg)] text-[var(--muted)]'
                        }`}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </details>
          <details className="ledger-more">
            <summary>Commitment lock</summary>
            <div className="max-w-xs pb-4">
              <label className="space-y-1">
                <span className="text-[11px] text-[var(--muted)]">Strict Lock Duration (hrs)</span>
                <input
                  type="number"
                  min="0"
                  max="168"
                  step="1"
                  required
                  value={lockHours}
                  onChange={(e) => setLockHours(Number(e.target.value))}
                  className="w-full border border-[var(--border-strong)] bg-[var(--bg)] px-2.5 py-2 font-mono"
                />
              </label>
            </div>
          </details>

          {error && (
            <div role="status" className="border border-[var(--fin-down)] bg-[var(--bg)] p-3 font-mono text-[var(--fin-down)]">
              {error}
            </div>
          )}

          <div className="pt-2 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-4">
            <p className="text-[11px] text-[var(--muted)] max-w-md">
              Reducing or closing existing positions is never blocked by Guard, cooldowns, or rest days.
            </p>
            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2.5 bg-[var(--accent)] text-[var(--accent-fg)] font-medium disabled:opacity-40 cursor-pointer"
            >
              Save rules
            </button>
          </div>
        </form>
      </section>

      <details className="ledger-detail-panel ledger-more">
        <summary>Decision log ({state.decisions.length})</summary>
        <p className="mb-3 text-xs text-[var(--muted)]">{state.history.length} rule revisions</p>

        {!recentDecisions.length ? (
          <p className="text-xs text-[var(--muted)]">No evaluated entry attempts logged yet.</p>
        ) : (
          <div className="divide-y divide-[var(--border)]">
            {recentDecisions.map((d) => (
              <div key={d.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <span
                    className={`font-mono font-semibold uppercase ${
                      d.outcome === 'blocked'
                        ? 'text-[var(--fin-down)]'
                        : d.outcome === 'acknowledged'
                          ? 'text-[var(--fin-warn)]'
                          : 'text-[var(--fin-up)]'
                    }`}
                  >
                    {d.outcome}
                  </span>
                  <span className="ml-2 text-[var(--fg-secondary)]">
                    {d.warnings.join(' · ') || 'All active rules satisfied'}
                  </span>
                </div>
                <span className="font-mono text-[11px] text-[var(--muted)]">
                  v{d.version} · {new Date(d.at).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </details>
    </div>
  );
}
