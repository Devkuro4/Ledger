import React, { useMemo, useState } from 'react';
import { ShieldAlert, ShieldCheck, Lock } from 'lucide-react';
import type { GuardRules, GuardState } from '../guard-model';
import { GuardShield3D, type ShieldSegmentInfo, type ShieldSegmentKey } from '../three/GuardShield3D';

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
  const [selectedKey, setSelectedKey] = useState<ShieldSegmentKey>('maxRiskPct');
  const [draft, setDraft] = useState<GuardRules>(state.rules);
  const [lockHours, setLockHours] = useState(0);
  const [error, setError] = useState('');

  // Keep local form synchronized when cloud state version bumps
  React.useEffect(() => {
    setDraft(state.rules);
  }, [state.version, state.rules]);

  const locked = state.lockedUntil > Date.now();
  const recentDecisions = state.decisions.slice(-20).reverse();

  const segments: ShieldSegmentInfo[] = useMemo(() => {
    const hasBlocked = state.decisions.some((d) => d.outcome === 'blocked');
    const hasWarn = state.decisions.some((d) => d.warnings.length > 0);
    const todayUtc = new Date().getUTCDay();
    const isRestToday = draft.restDays.includes(todayUtc);

    return [
      {
        key: 'maxRiskPct',
        label: 'Max Risk / Trade',
        value: `${draft.maxRiskPct}%`,
        status: hasBlocked ? 'violation' : 'ok',
      },
      {
        key: 'maxLeverage',
        label: 'Max Leverage',
        value: `${draft.maxLeverage}x`,
        status: draft.maxLeverage > 25 ? 'warn' : 'ok',
      },
      {
        key: 'maxDailyLossPct',
        label: 'Daily Loss Limit',
        value: `${draft.maxDailyLossPct}%`,
        status: hasWarn ? 'warn' : 'ok',
      },
      {
        key: 'maxTrades',
        label: 'Daily Trade Limit',
        value: `${draft.maxTrades} / day`,
        status: 'ok',
      },
      {
        key: 'cooldownMinutes',
        label: 'Post-Exit Cooldown',
        value: `${draft.cooldownMinutes} min`,
        status: draft.cooldownMinutes === 0 ? 'warn' : 'ok',
      },
      {
        key: 'restDays',
        label: 'Rest Days (UTC)',
        value: draft.restDays.length ? draft.restDays.map((d) => DAYS[d]).join(', ') : 'None',
        status: isRestToday ? 'warn' : 'ok',
      },
      {
        key: 'commitment',
        label: 'Commitment Lock',
        value: locked ? 'Active' : 'Unlocked',
        status: locked ? 'ok' : 'warn',
      },
    ];
  }, [draft, locked, state.decisions]);

  const activeSeg = segments.find((s) => s.key === selectedKey) ?? segments[0];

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
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Interactive 3D Layered Risk Shield */}
        <section className="xl:col-span-5 border border-[var(--border)] bg-[var(--bg-elevated)] p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
            <div>
              <h2 className="text-sm font-semibold">Risk Protection Shield</h2>
              <p className="text-[11px] text-[var(--muted)]">
                Rotate or click any metallic segment to inspect protection evidence
              </p>
            </div>
            <span className="font-mono text-[11px] text-[var(--muted)]">v{state.version}</span>
          </div>

          <GuardShield3D
            state={state}
            segments={segments}
            selectedKey={selectedKey}
            onSelect={setSelectedKey}
            height={330}
          />

          {/* Selected Segment Evidence */}
          <div className="border border-[var(--border)] bg-[var(--bg)] p-4 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold flex items-center gap-2">
                {activeSeg.status === 'violation' ? (
                  <ShieldAlert className="w-4 h-4 text-[var(--fin-down)]" />
                ) : (
                  <ShieldCheck className="w-4 h-4 text-[var(--fg)]" />
                )}
                {activeSeg.label}
              </span>
              <span className="font-mono font-semibold">{activeSeg.value}</span>
            </div>
            <p className="text-[11px] text-[var(--muted)]">
              {selectedKey === 'commitment'
                ? locked
                  ? `Strict commitment locked until ${new Date(state.lockedUntil).toLocaleString()}. Loosening rules is blocked until expiry.`
                  : 'No active time lock. Set a Strict commitment duration (1–168h) to prevent impulsive loosening.'
                : `Configured under ${draft.mode.toUpperCase()} accountability. ${state.decisions.length} historical entry evaluations logged.`}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-1.5 text-[11px]">
            {segments.map((s) => (
              <button
                key={s.key}
                type="button"
                onClick={() => setSelectedKey(s.key)}
                className={`px-2.5 py-2 border text-left flex items-center justify-between cursor-pointer ${
                  selectedKey === s.key
                    ? 'border-[var(--fg)] bg-[var(--bg-muted)] font-semibold'
                    : 'border-[var(--border)] text-[var(--muted)]'
                }`}
              >
                <span className="truncate">{s.label}</span>
                <span className="font-mono ml-2">{s.value}</span>
              </button>
            ))}
          </div>
        </section>

        {/* Right: Constitution Editor */}
        <section className="xl:col-span-7 border border-[var(--border)] bg-[var(--bg-elevated)] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
            <div>
              <h2 className="text-sm font-semibold">Personal Risk Constitution</h2>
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

          <form onSubmit={handleSubmit} className="mt-5 space-y-6 text-xs">
            {/* 01 Accountability Mode */}
            <div>
              <h3 className="text-xs font-mono uppercase tracking-[0.12em] text-[var(--muted)] mb-2">
                01. Accountability Mode
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {([
                  ['observer', 'Observer', 'Log warnings without blocking'],
                  ['coach', 'Coach', 'Require explicit warning acknowledgement'],
                  ['strict', 'Strict', 'Reject non-compliant simulated entries'],
                ] as const).map(([mode, title, desc]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setDraft({ ...draft, mode })}
                    className={`p-3 border text-left transition-colors cursor-pointer ${
                      draft.mode === mode
                        ? 'border-[var(--fg)] bg-[var(--bg-muted)]'
                        : 'border-[var(--border)] bg-[var(--bg)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <div className="font-semibold text-[var(--fg)]">{title}</div>
                    <div className="text-[11px] text-[var(--muted)] mt-1">{desc}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* 02 Exposure Limits */}
            <div>
              <h3 className="text-xs font-mono uppercase tracking-[0.12em] text-[var(--muted)] mb-2">
                02. Exposure &amp; Frequency Limits
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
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
              <label className="flex items-center gap-2 mt-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.requirePlan}
                  onChange={(e) => setDraft({ ...draft, requirePlan: e.target.checked })}
                />
                <span>Require an active committed blueprint before simulated entry</span>
              </label>
            </div>

            {/* 03 Scheduled Rest Days */}
            <div>
              <h3 className="text-xs font-mono uppercase tracking-[0.12em] text-[var(--muted)] mb-2">
                03. Scheduled Rest Days (UTC)
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {DAYS.map((day, idx) => {
                  const active = draft.restDays.includes(idx);
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => toggleDay(idx)}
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
                Save constitution
              </button>
            </div>
          </form>
        </section>
      </div>

      {/* Decision & Revision History */}
      <section className="border border-[var(--border)] bg-[var(--bg-elevated)] p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
          <h2 className="text-sm font-semibold">Guard Decision Log ({state.decisions.length})</h2>
          <span className="font-mono text-[11px] text-[var(--muted)]">
            {state.history.length} constitution revisions
          </span>
        </div>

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
      </section>
    </div>
  );
}
