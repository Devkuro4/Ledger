import React, { useState } from 'react';
import { ArrowUpRight, Lock, ShieldAlert, ShieldCheck } from 'lucide-react';
import type { GuardRules, GuardState } from '../guard-model';

const MODES = [
  {
    value: 'observer',
    label: 'Observer',
    detail: 'Records rule breaches without blocking entries.',
  },
  {
    value: 'coach',
    label: 'Coach',
    detail: 'Warns and asks you to acknowledge before entering.',
  },
  {
    value: 'strict',
    label: 'Strict',
    detail: 'Blocks new or increased entries inside LEDGER that break your rules.',
  },
] as const;

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function GuardPage({
  state,
  equity = 1000,
  busy,
  onSave,
  onOpenTrade,
}: {
  state: GuardState;
  equity?: number;
  busy: boolean;
  onSave: (rules: GuardRules, version: number, lockHours: number) => Promise<void>;
  onOpenTrade?: () => void;
}) {
  const [draft, setDraft] = useState<GuardRules>(state.rules);
  const [lockHours, setLockHours] = useState(0);
  const [error, setError] = useState('');

  React.useEffect(() => {
    setDraft(state.rules);
  }, [state.version, state.rules]);

  const locked = state.lockedUntil > Date.now();
  const recentDecisions = state.decisions.slice(-20).reverse();
  const latestDecision = recentDecisions[0];
  const latestBlocked = latestDecision?.outcome === 'blocked';

  const maxRiskDollars = (Math.max(0, equity) * (draft.maxRiskPct || 0)) / 100;
  const maxDailyLossDollars = (Math.max(0, equity) * (draft.maxDailyLossPct || 0)) / 100;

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

  const modeLabel = MODES.find((m) => m.value === state.rules.mode)?.label ?? state.rules.mode;

  return (
    <div className="cx-page">
      <aside className="dh-evidence"><p className="dh-kicker">GUARD · YOUR BOUNDARIES</p><h2>Protect the decisions you made calmly.</h2><p>Choose your own rules, review recent warnings, and respect planned rest. Restrictions apply only to supported new paper exposure; external restrictions are advisory. Risk-reducing actions stay available.</p>{latestDecision&&<p>Latest recorded entry decision: {latestDecision.outcome}{latestDecision.warnings.length?` · ${latestDecision.warnings.join(" · ")}`:""}</p>}</aside>
      {/* Five-Second Readability Header: Decision -> Reason -> Next Action */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="cx-k">
            Guard · Personal constitution · v{state.version}
          </div>
          <h1 className="text-2xl sm:text-4xl font-bold tracking-tight flex items-center gap-2.5">
            {latestBlocked ? (
              <>
                <ShieldAlert className="w-7 h-7 text-[var(--fin-down)] shrink-0" />
                <span>Last entry blocked · {latestDecision.warnings[0] || 'Rule limit exceeded'}</span>
              </>
            ) : (
              <>
                <ShieldCheck className="w-7 h-7 text-[var(--cx-text)] shrink-0" />
                <span>Guard active · {modeLabel} mode</span>
              </>
            )}
          </h1>
          <p className="text-xs text-[var(--cx-subtle)] max-w-2xl">
            {latestBlocked
              ? `Rule version ${latestDecision.version}. Review your plan size and saved limits. You can still close open positions.`
              : `Saved per-trade limit ${state.rules.maxRiskPct}% · Max leverage ${state.rules.maxLeverage}×. Reducing risk remains available.`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
          {locked && (
            <span className="cx-pill !py-1.5 !px-3 text-xs text-[var(--fin-warn)] inline-flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5" /> Locked until {new Date(state.lockedUntil).toLocaleDateString()}
            </span>
          )}
          {onOpenTrade && (
            <button
              type="button"
              onClick={onOpenTrade}
              className="cx-pill cx-pill-btn !py-1.5 !px-3.5 text-xs inline-flex items-center gap-1"
            >
              Open Trade <ArrowUpRight size={13} />
            </button>
          )}
        </div>
      </div>

      {/* Primary Rules Editor */}
      <section className="cx-g">
        <form
          onSubmit={handleSubmit}
          onInvalid={(event) =>
            (event.target as HTMLElement).closest('details')?.setAttribute('open', '')
          }
          className="space-y-6 text-xs"
        >
          {/* 01 Accountability Mode */}
          <div>
            <div className="cx-k mb-2">Accountability level</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5" role="group" aria-label="Accountability mode">
              {MODES.map(({ value, label, detail }) => {
                const active = draft.mode === value;
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setDraft({ ...draft, mode: value })}
                    aria-pressed={active}
                    className={`p-3 rounded-xl border text-left cursor-pointer transition-colors ${
                      active
                        ? 'border-[var(--cx-text)] bg-[var(--cx-pill-bg)]'
                        : 'border-[var(--cx-line)] hover:border-[var(--cx-card-border)]'
                    }`}
                  >
                    <div className="font-semibold text-[var(--cx-text)]">{label}</div>
                    <div className="text-[11px] text-[var(--cx-muted)] mt-1 leading-snug">{detail}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 02 Risk Limits */}
          <div>
            <div className="cx-k mb-2">Risk limits</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <label className="space-y-1">
                <span className="text-[11px] text-[var(--cx-muted)]">
                  Max Risk per Trade (%) · ~${maxRiskDollars.toFixed(2)}
                </span>
                <input
                  type="number"
                  min="0.01"
                  step="any"
                  required
                  value={draft.maxRiskPct}
                  onChange={(e) => setDraft({ ...draft, maxRiskPct: Number(e.target.value) })}
                  className="cx-input cx-m"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-[var(--cx-muted)]">Max Leverage (×)</span>
                <input
                  type="number"
                  min="1"
                  step="any"
                  required
                  value={draft.maxLeverage}
                  onChange={(e) => setDraft({ ...draft, maxLeverage: Number(e.target.value) })}
                  className="cx-input cx-m"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-[var(--cx-muted)]">
                  Daily Loss Limit (%) · ~${maxDailyLossDollars.toFixed(2)}
                </span>
                <input
                  type="number"
                  min="0.01"
                  step="any"
                  required
                  value={draft.maxDailyLossPct}
                  onChange={(e) => setDraft({ ...draft, maxDailyLossPct: Number(e.target.value) })}
                  className="cx-input cx-m"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-[var(--cx-muted)]">Max Trades / UTC Day</span>
                <input
                  type="number"
                  min="1"
                  step="1"
                  required
                  value={draft.maxTrades}
                  onChange={(e) => setDraft({ ...draft, maxTrades: Number(e.target.value) })}
                  className="cx-input cx-m"
                />
              </label>
            </div>
            <label className="flex items-center gap-2 mt-3.5 cursor-pointer text-[var(--cx-subtle)]">
              <input
                type="checkbox"
                checked={draft.requirePlan}
                onChange={(e) => setDraft({ ...draft, requirePlan: e.target.checked })}
              />
              <span>Require an active committed plan before opening a position</span>
            </label>
          </div>

          {/* More: Cooldown, Rest Days, Commitment Lock */}
          <details className="cx-details !p-4">
            <summary>
              <span>More · Cooldowns, rest days &amp; Strict commitment lock</span>
              <span className="cx-k">
                {draft.cooldownMinutes}m cooldown · {draft.restDays.length} rest days
              </span>
            </summary>
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="space-y-1">
                  <span className="text-[11px] text-[var(--cx-muted)]">Cooldown After Exit (minutes)</span>
                  <input
                    type="number"
                    min="0"
                    max="1440"
                    step="1"
                    required
                    value={draft.cooldownMinutes}
                    onChange={(e) => setDraft({ ...draft, cooldownMinutes: Number(e.target.value) })}
                    className="cx-input cx-m"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[var(--cx-muted)]">Strict Lock Duration (hours, optional)</span>
                  <input
                    type="number"
                    min="0"
                    max="168"
                    step="1"
                    required
                    value={lockHours}
                    onChange={(e) => setLockHours(Number(e.target.value))}
                    className="cx-input cx-m"
                  />
                </label>
              </div>
              <div>
                <div className="cx-k mb-2">Scheduled rest days (UTC — streaks stay protected)</div>
                <div className="flex flex-wrap gap-1.5">
                  {DAYS.map((day, idx) => {
                    const active = draft.restDays.includes(idx);
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => toggleDay(idx)}
                        aria-pressed={active}
                        className={`cx-pill cx-pill-btn cx-m ${active ? 'on' : ''}`}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </details>

          {error && (
            <div role="status" className="border border-[var(--fin-down)] rounded-xl p-3 cx-m text-[var(--fin-down)]">
              {error}
            </div>
          )}

          <div className="pt-3 border-t border-[var(--cx-line)] flex flex-wrap items-center justify-between gap-4">
            <p className="text-[11px] text-[var(--cx-muted)] max-w-lg">
              External accounts cannot be blocked by LEDGER (advisory evaluation only). Closing or reducing existing positions is always allowed.
            </p>
            <button type="submit" disabled={busy} className="cx-btn !py-2.5 !px-5 text-xs">
              Save Guard rules
            </button>
          </div>
        </form>
      </section>

      <details className="cx-details text-xs">
        <summary>How Guard calculates risk</summary>
        <p className="text-[var(--cx-muted)]">
          Estimated loss at stop = distance from entry to stop × size × instrument multiplier.
          Missing stop or account equity is shown as unknown risk for external trades.
        </p>
      </details>

      {/* More: Decision Audit Log */}
      <details className="cx-details">
        <summary>
          <span>More · Guard decision log ({state.decisions.length})</span>
          <span className="cx-k">{state.history.length} rule versions</span>
        </summary>
        {!recentDecisions.length ? (
          <p className="text-xs text-[var(--cx-muted)]">No trades evaluated by Guard yet.</p>
        ) : (
          <div className="divide-y divide-[var(--cx-line)]">
            {recentDecisions.map((d) => (
              <div key={d.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <span
                    className={`cx-m font-semibold uppercase ${
                      d.outcome === 'blocked'
                        ? 'text-[var(--fin-down)]'
                        : d.outcome === 'acknowledged'
                          ? 'text-[var(--fin-warn)]'
                          : 'text-[var(--fin-up)]'
                    }`}
                  >
                    {d.outcome}
                  </span>
                  <span className="ml-2 text-[var(--cx-subtle)]">
                    {d.warnings.join(' · ') || 'All active rules satisfied'}
                  </span>
                </div>
                <span className="cx-m text-[11px] text-[var(--cx-muted)]">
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
