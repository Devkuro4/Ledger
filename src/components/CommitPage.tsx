import './concept.css';
import React, { useMemo, useRef, useState } from 'react';
import { ArrowUpRight, RotateCcw } from 'lucide-react';
import type { Execution, Plan } from '../engine';
import type { Paper } from '../paper';
import {
  bounds,
  commitmentIssues,
  planState,
  plannedMetrics,
  type Mood,
  type Platform,
} from '../commit-model';
import { planLevels } from '../visual-model';
type BlueprintZone = 'entry' | 'stop' | 'target' | 'leverage';

const fmt = (v: number | null | undefined) =>
  v == null || !Number.isFinite(v) ? '—' : v.toLocaleString(undefined, { maximumSignificantDigits: 6 });

const DEFAULT_FORM = {
  platform: 'simulation' as Platform,
  accountId: 'preview',
  market: 'SOL-PERP',
  side: 'long' as 'long' | 'short',
  entryMin: '148',
  entryMax: '150',
  stop: '145',
  target: '159',
  size: '2',
  leverage: '3',
  unitMultiplier: '1',
  riskLimit: '25',
  mood: 'focused' as Mood | '',
  setup: '',
  expiresHours: '24',
  rationale: '',
};

export function CommitPage({
  plans,
  executions,
  paper,
  busy,
  onSave,
  onCancel,
  onTrade,
}: {
  plans: Plan[];
  executions: Execution[];
  paper: Paper;
  busy: boolean;
  onSave: (p: Plan) => Promise<void>;
  onCancel: (id: string) => Promise<void>;
  onTrade: (id: string) => void;
}) {
  const [form, setForm] = useState(DEFAULT_FORM);
  const [supersedes, setSupersedes] = useState<string | undefined>(undefined);
  const [selectedZone, setSelectedZone] = useState<BlueprintZone | null>('entry');
  const [filter, setFilter] = useState<'all' | 'committed' | 'draft' | 'history'>('all');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const moreSettings = useRef<HTMLDetailsElement>(null);

  const candidate: Plan = useMemo(() => {
    const eMin = Number(form.entryMin);
    const eMax = Number(form.entryMax);
    const entry = Number.isFinite(eMin) && Number.isFinite(eMax) ? (eMin + eMax) / 2 : Number(form.entryMin) || 0;
    const now = Date.now();
    const expH = Number(form.expiresHours);
    return {
      id: 'preview-blueprint',
      accountId: form.platform === 'simulation' ? 'preview' : form.accountId.trim(),
      platform: form.platform,
      market: form.market.trim().toUpperCase(),
      side: form.side,
      entry,
      entryMin: eMin,
      entryMax: eMax,
      stop: Number(form.stop),
      target: Number(form.target),
      size: Number(form.size),
      leverage: Number(form.leverage),
      unitMultiplier: form.platform === 'metatrader' ? Number(form.unitMultiplier) : 1,
      riskLimit: Number(form.riskLimit) > 0 ? Number(form.riskLimit) : undefined,
      mood: form.mood ? (form.mood as Mood) : undefined,
      setup: form.setup.trim() || undefined,
      rationale: form.rationale.trim() || 'Structured setup commitment',
      committedAt: new Date(now).toISOString(),
      expiresAt: expH > 0 ? new Date(now + expH * 3600000).toISOString() : undefined,
      ...(supersedes ? { supersedes } : {}),
    };
  }, [form, supersedes]);

  const issues = useMemo(() => commitmentIssues(candidate), [candidate]);
  const metrics = useMemo(() => plannedMetrics(candidate), [candidate]);
  const levels = useMemo(() => planLevels(candidate), [candidate]);

  const submitPlan = async (asDraft: boolean) => {
    setError('');
    const p: Plan = {
      ...candidate,
      id: crypto.randomUUID(),
      committedAt: new Date().toISOString(),
      ...(asDraft ? { draft: true as const } : {}),
    };
    const check = commitmentIssues(p);
    if (check.length) {
      setError(check.join(' · '));
      return;
    }
    if (!asDraft && !form.rationale.trim()) {
      setError('Add your trade rationale under More settings before committing.');
      if (moreSettings.current) moreSettings.current.open = true;
      return;
    }
    setSaving(true);
    try {
      await onSave(p);
      setSupersedes(undefined);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  const loadIntoStudio = (p: Plan, isRevision: boolean) => {
    const [lo, hi] = bounds(p);
    setForm({
      platform: p.platform ?? (p.accountId === 'preview' ? 'simulation' : 'solana'),
      accountId: p.accountId,
      market: p.market,
      side: p.side,
      entryMin: String(lo),
      entryMax: String(hi),
      stop: String(p.stop),
      target: String(p.target),
      size: String(p.size),
      leverage: String(p.leverage),
      unitMultiplier: String(p.unitMultiplier ?? 1),
      riskLimit: p.riskLimit !== undefined ? String(p.riskLimit) : '25',
      mood: p.mood ?? 'focused',
      setup: p.setup ?? '',
      expiresHours: '24',
      rationale: p.rationale,
    });
    setSupersedes(isRevision ? p.id : undefined);
    setError('');
  };

  const filteredPlans = useMemo(() => {
    return plans
      .slice()
      .reverse()
      .filter((p) => {
        const st = planState(p, plans, executions, paper.positions);
        if (filter === 'committed') return st === 'committed';
        if (filter === 'draft') return st === 'draft';
        if (filter === 'history') return ['completed', 'cancelled', 'expired', 'superseded', 'matched'].includes(st);
        return true;
      });
  }, [plans, executions, paper.positions, filter]);

  const zoneDetails: Record<BlueprintZone, { title: string; summary: string }> = {
    entry: {
      title: 'Entry range',
      summary: `${form.entryMin || '—'} to ${form.entryMax || '—'} · Midpoint ${fmt(candidate.entry)} · Size ${form.size || '—'}`,
    },
    stop: {
      title: 'Stop level',
      summary: `Stop @ ${form.stop || '—'} · Worst-case planned risk: ${fmt(metrics.risk)} quote units (limit ${form.riskLimit || 'none'})`,
    },
    target: {
      title: 'Profit target',
      summary: `Target @ ${form.target || '—'} · Potential reward: ${fmt(metrics.reward)} · R/R ${metrics.ratio ? `${metrics.ratio.toFixed(2)}:1` : '—'}`,
    },
    leverage: {
      title: 'Leverage and exposure',
      summary: `${form.leverage || '1'}x leverage · Gross notional ${fmt(candidate.entry * candidate.size * (candidate.unitMultiplier ?? 1))}`,
    },
  };

  return (
    <div className="ledger-detail-page space-y-6">
      <header className="cx-commit-head">
        <div className="cx-eyebrow">Commit · price ladder</div>
        <h1 className="cx-commit-title">
          {candidate.market || 'Your plan'}{' '}
          <span className="cx-grad-text capitalize">{candidate.side}</span>
        </h1>
        <p>Set your entry, stop, and target.</p>
      </header>

      <div className="ledger-detail-split ledger-activity-surface">
        {/* Left: Planning Controls */}
        <section className="ledger-detail-panel space-y-5">
          <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
            <div>
              <h2 className="text-sm font-semibold">
                {supersedes ? 'Revise Commitment Blueprint' : 'Trade plan'}
              </h2>
            </div>
            {supersedes && (
              <button
                type="button"
                onClick={() => setSupersedes(undefined)}
                className="inline-flex items-center gap-1 text-[11px] font-mono text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" /> Cancel revision
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-[11px] text-[var(--muted)]">Venue / Mode</span>
              <select
                value={form.platform}
                onChange={(e) => {
                  const nextPlat = e.target.value as Platform;
                  setForm({
                    ...form,
                    platform: nextPlat,
                    accountId: nextPlat === 'simulation' ? 'preview' : form.accountId === 'preview' ? 'external-1' : form.accountId,
                  });
                }}
                className="w-full border border-[var(--border-strong)] bg-[var(--bg)] px-2.5 py-2"
              >
                <option value="simulation">Paper Simulation</option>
                <option value="solana">Solana External</option>
                <option value="metatrader">MetaTrader External</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-[11px] text-[var(--muted)]">Market</span>
              <input
                type="text"
                value={form.market}
                onChange={(e) => setForm({ ...form, market: e.target.value })}
                placeholder="SOL-PERP"
                className="w-full border border-[var(--border-strong)] bg-[var(--bg)] px-2.5 py-2 font-mono uppercase"
              />
            </label>

            <div className="space-y-1">
              <span id="commit-direction-label" className="text-[11px] text-[var(--muted)]">Direction</span>
              <div role="group" aria-labelledby="commit-direction-label" className="ledger-segments grid grid-cols-2">
                {(['long', 'short'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setForm({ ...form, side: s })}
                    aria-pressed={form.side === s}
                    className="ledger-feedback-control capitalize"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {form.platform !== 'simulation' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="text-[11px] text-[var(--muted)]">External Account Reference</span>
                <input
                  type="text"
                  value={form.accountId}
                  onChange={(e) => setForm({ ...form, accountId: e.target.value })}
                  className="w-full border border-[var(--border-strong)] bg-[var(--bg)] px-2.5 py-2 font-mono"
                />
              </label>
              {form.platform === 'metatrader' && (
                <label className="space-y-1">
                  <span className="text-[11px] text-[var(--muted)]">Contract / Unit Multiplier</span>
                  <input
                    type="number"
                    min="0.0001"
                    step="any"
                    value={form.unitMultiplier}
                    onChange={(e) => setForm({ ...form, unitMultiplier: e.target.value })}
                    className="w-full border border-[var(--border-strong)] bg-[var(--bg)] px-2.5 py-2 font-mono"
                  />
                </label>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-[11px] text-[var(--muted)]">Entry Min</span>
              <input
                type="number"
                step="any"
                value={form.entryMin}
                onChange={(e) => setForm({ ...form, entryMin: e.target.value })}
                className="w-full border border-[var(--border-strong)] bg-[var(--bg)] px-2.5 py-2 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-[var(--muted)]">Entry Max</span>
              <input
                type="number"
                step="any"
                value={form.entryMax}
                onChange={(e) => setForm({ ...form, entryMax: e.target.value })}
                className="w-full border border-[var(--border-strong)] bg-[var(--bg)] px-2.5 py-2 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-[var(--muted)]">Stop Loss</span>
              <input
                type="number"
                step="any"
                value={form.stop}
                onChange={(e) => setForm({ ...form, stop: e.target.value })}
                className="w-full border border-[var(--border-strong)] bg-[var(--bg)] px-2.5 py-2 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-[var(--muted)]">Take Profit</span>
              <input
                type="number"
                step="any"
                value={form.target}
                onChange={(e) => setForm({ ...form, target: e.target.value })}
                className="w-full border border-[var(--border-strong)] bg-[var(--bg)] px-2.5 py-2 font-mono"
              />
            </label>
          </div>

          <details ref={moreSettings} className="ledger-more">
            <summary>More settings</summary>
            <div className="space-y-4 pb-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="text-[11px] text-[var(--muted)]">Position Size</span>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={form.size}
                    onChange={(e) => setForm({ ...form, size: e.target.value })}
                    className="w-full border border-[var(--border-strong)] bg-[var(--bg)] px-2.5 py-2 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[var(--muted)]">Leverage (x)</span>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    value={form.leverage}
                    onChange={(e) => setForm({ ...form, leverage: e.target.value })}
                    className="w-full border border-[var(--border-strong)] bg-[var(--bg)] px-2.5 py-2 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[var(--muted)]">Max Risk Limit</span>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={form.riskLimit}
                    onChange={(e) => setForm({ ...form, riskLimit: e.target.value })}
                    className="w-full border border-[var(--border-strong)] bg-[var(--bg)] px-2.5 py-2 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[var(--muted)]">Valid For (hrs)</span>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={form.expiresHours}
                    onChange={(e) => setForm({ ...form, expiresHours: e.target.value })}
                    className="w-full border border-[var(--border-strong)] bg-[var(--bg)] px-2.5 py-2 font-mono"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="text-[11px] text-[var(--muted)]">Setup Tag (optional)</span>
                  <input
                    type="text"
                    maxLength={100}
                    value={form.setup}
                    onChange={(e) => setForm({ ...form, setup: e.target.value })}
                    placeholder="Range reclaim / Pullback"
                    className="w-full border border-[var(--border-strong)] bg-[var(--bg)] px-2.5 py-2"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[var(--muted)]">Pre-Trade Check-In</span>
                  <select
                    value={form.mood}
                    onChange={(e) => setForm({ ...form, mood: e.target.value as Mood | '' })}
                    className="w-full border border-[var(--border-strong)] bg-[var(--bg)] px-2.5 py-2"
                  >
                    <option value="focused">Focused</option>
                    <option value="calm">Calm</option>
                    <option value="anxious">Anxious</option>
                    <option value="frustrated">Frustrated</option>
                    <option value="excited">Excited</option>
                    <option value="tired">Tired</option>
                  </select>
                </label>
              </div>

              <label className="block space-y-1 text-xs">
                <span className="text-[11px] text-[var(--muted)]">Setup Rationale &amp; Invalidation Thesis</span>
                <textarea
                  rows={3}
                  maxLength={800}
                  value={form.rationale}
                  onChange={(e) => setForm({ ...form, rationale: e.target.value })}
                  placeholder="Document what confirms this setup and what price action invalidates it."
                  className="w-full border border-[var(--border-strong)] bg-[var(--bg)] p-2.5 text-xs"
                />
              </label>
            </div>
          </details>

          {issues.length > 0 && (
            <div className="border border-[var(--border)] bg-[var(--bg)] p-2.5 text-xs text-[var(--fin-warn)] font-mono">
              {issues.join(' · ')}
            </div>
          )}

          {error && (
            <div role="status" className="border border-[var(--fin-down)] bg-[var(--bg)] p-2.5 text-xs font-mono text-[var(--fin-down)]">
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              disabled={busy || saving || issues.length > 0}
              onClick={() => void submitPlan(false)}
              className="px-5 py-2.5 text-xs font-medium bg-[var(--accent)] text-[var(--accent-fg)] disabled:opacity-40 hover:opacity-90 transition-opacity cursor-pointer"
            >
              {supersedes ? 'Commit revision' : 'Commit blueprint'}
            </button>
            <button
              type="button"
              disabled={busy || saving}
              onClick={() => void submitPlan(true)}
              className="px-4 py-2.5 text-xs font-medium border border-[var(--border-strong)] bg-[var(--bg)] hover:border-[var(--fg)] transition-colors cursor-pointer"
            >
              Save draft
            </button>
          </div>
        </section>

        <section className="ledger-detail-panel space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
            <div>
              <h2 className="text-sm font-semibold">Trade blueprint</h2>
              <p className="text-[11px] text-[var(--muted)]">
                Select a level to highlight it and inspect its details.
              </p>
            </div>
          </div>

          <div className="ledger-price-plot">
            {levels ? (
              <svg viewBox="0 0 460 220" className="w-full h-full" role="img" aria-label="Planned stop, entry, and target prices">
                {(() => {
                  const y = (n: number) =>
                    20 + ((levels.scale.hi - n) / (levels.scale.hi - levels.scale.lo)) * 170;
                  const edge = candidate.side === 'long' ? levels.hi : levels.lo;
                  return (
                    <>
                      <defs>
                        <linearGradient id="cx-reward" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0" style={{ stopColor: 'var(--fg)', stopOpacity: 0.22 }} />
                          <stop offset="1" style={{ stopColor: 'var(--fg)', stopOpacity: 0 }} />
                        </linearGradient>
                        <pattern id="cx-risk" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                          <line x1="0" y1="0" x2="0" y2="8" style={{ stroke: 'var(--fg)', strokeOpacity: 0.22 }} strokeWidth="1" />
                        </pattern>
                        <filter id="cx-glow" x="-5%" y="-60%" width="110%" height="220%">
                          <feGaussianBlur stdDeviation="3" />
                        </filter>
                      </defs>
                      <rect
                        x="28"
                        y={Math.min(y(edge), y(levels.target))}
                        width="270"
                        height={Math.abs(y(edge) - y(levels.target))}
                        fill="url(#cx-reward)"
                      />
                      <rect
                        x="28"
                        y={Math.min(y(edge), y(levels.stop))}
                        width="270"
                        height={Math.abs(y(edge) - y(levels.stop))}
                        fill="url(#cx-risk)"
                      />
                      <rect
                        x="28"
                        y={y(levels.hi) - 2}
                        width="270"
                        height={Math.max(5, y(levels.lo) - y(levels.hi) + 4)}
                        fill="var(--fg)"
                        opacity="0.28"
                      />
                      <line
                        x1="28" x2="298" y1={y(levels.target)} y2={y(levels.target)}
                        stroke="var(--fg)" strokeWidth="5" opacity="0.4" filter="url(#cx-glow)"
                      />
                      {metrics.ratio ? (
                        <text x="288" y={(y(edge) + y(levels.target)) / 2 + 12} textAnchor="end" fill="var(--fg)" fontSize="30" fontWeight="700">
                          {metrics.ratio.toFixed(1)} : 1
                        </text>
                      ) : null}
                      {[
                        [levels.target, 'Target', 'var(--fg)', 'target'],
                        [edge, 'Worst entry', 'var(--fg)', 'entry'],
                        [levels.stop, 'Stop', 'var(--muted)', 'stop'],
                      ].map(([val, lbl, col, zone]) => (
                        <g key={String(lbl)}>
                          <line
                            x1="28"
                            x2="306"
                            y1={y(Number(val))}
                            y2={y(Number(val))}
                            stroke={String(col)}
                            strokeWidth={selectedZone === zone ? 3 : zone === 'target' ? 2 : 1.25}
                            strokeDasharray={zone === 'stop' && selectedZone !== zone ? '6 5' : undefined}
                          />
                          <text
                            x="314"
                            y={y(Number(val)) + 4}
                            fill={String(col)}
                            fontSize="11"
                            fontFamily="JetBrains Mono"
                            letterSpacing=".04em"
                          >
                            {String(lbl).toUpperCase()} {fmt(Number(val))}
                          </text>
                        </g>
                      ))}
                    </>
                  );
                })()}
              </svg>
            ) : (
              <p className="text-xs text-[var(--muted)]">
                Enter a valid entry range, stop, and target to see the price diagram.
              </p>
            )}
          </div>

          {/* Zone Selector Buttons + Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            {([
              ['entry', 'Entry Zone'],
              ['stop', 'Stop'],
              ['target', 'Target'],
              ['leverage', 'Leverage'],
            ] as const).map(([z, label]) => (
              <button
                key={z}
                type="button"
                onClick={() => setSelectedZone(z)}
                aria-pressed={selectedZone === z}
                className={`px-3 py-2 border text-left transition-colors cursor-pointer ${
                  selectedZone === z
                    ? 'border-[var(--fg)] bg-[var(--bg-muted)] font-semibold'
                    : 'border-[var(--border)] bg-[var(--bg)] text-[var(--muted)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {selectedZone && (
            <div className="border border-[var(--border)] bg-[var(--bg)] p-3 text-xs">
              <div className="font-semibold">{zoneDetails[selectedZone].title}</div>
              <div className="font-mono text-[11px] text-[var(--muted)] mt-1">
                {zoneDetails[selectedZone].summary}
              </div>
            </div>
          )}

          <dl className="ledger-stat-rack ledger-stat-rack-three">
            <div>
              <dt className="font-sans text-[11px] text-[var(--muted)]">Planned Risk</dt>
              <dd className="text-sm font-semibold cx-mono mt-0.5">{fmt(metrics.risk)}</dd>
            </div>
            <div>
              <dt className="font-sans text-[11px] text-[var(--muted)]">Potential Reward</dt>
              <dd className="text-sm font-semibold cx-mono mt-0.5">{fmt(metrics.reward)}</dd>
            </div>
            <div>
              <dt className="font-sans text-[11px] text-[var(--muted)]">Reward / Risk</dt>
              <dd className="text-sm font-semibold mt-0.5">{metrics.ratio ? `${metrics.ratio.toFixed(2)} : 1` : '—'}</dd>
            </div>
          </dl>

          {Number(form.expiresHours) > 0 && (
            <div className="cx-glass cx-window">
              <div className="cx-eyebrow">Plan window</div>
              <div className="cx-mono cx-window-time">{String(Math.floor(Number(form.expiresHours))).padStart(2, '0')}:00:00</div>
              <small>The plan expires this long after you commit it.</small>
            </div>
          )}
        </section>
      </div>

      <details className="ledger-detail-panel ledger-more">
        <summary>Saved plans ({plans.length})</summary>
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3">
          <div className="inline-flex border border-[var(--border)] bg-[var(--bg)] p-0.5">
            {([
              ['all', 'All'],
              ['committed', 'Committed'],
              ['draft', 'Drafts'],
              ['history', 'History'],
            ] as const).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setFilter(k)}
                aria-pressed={filter === k}
                className={`px-3 py-1 text-[11px] cursor-pointer ${
                  filter === k ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-medium' : 'text-[var(--muted)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {!filteredPlans.length ? (
          <p className="text-xs text-[var(--muted)] py-4">No plans match this filter.</p>
        ) : (
          <div className="divide-y divide-[var(--border)]">
            {filteredPlans.map((p) => {
              const st = planState(p, plans, executions, paper.positions);
              const pm = plannedMetrics(p);
              const [lo, hi] = bounds(p);
              return (
                <div key={p.id} className="py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm">{p.market}</span>
                      <span className="font-mono uppercase text-[var(--muted)]">· {p.side}</span>
                      <span className="font-mono text-[11px] text-[var(--muted)]">· {st}</span>
                      {p.setup && <span className="text-[11px] text-[var(--muted)]">· {p.setup}</span>}
                    </div>
                    <div className="font-mono text-[11px] text-[var(--muted)]">
                      Entry {lo}–{hi} · Stop {p.stop} · Target {p.target} · Size {p.size} · {p.leverage}x · R/R{' '}
                      {pm.ratio ? `${pm.ratio.toFixed(2)}:1` : '—'}
                    </div>
                    <p className="text-[var(--fg-secondary)]">{p.rationale}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {st === 'committed' && (p.platform === 'simulation' || p.accountId === 'preview') && (
                      <button
                        type="button"
                        onClick={() => onTrade(p.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 bg-[var(--accent)] text-[var(--accent-fg)] font-medium cursor-pointer"
                      >
                        Review in Terminal <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {['draft', 'committed', 'expired'].includes(st) && (
                      <>
                        <button
                          type="button"
                          onClick={() => loadIntoStudio(p, true)}
                          className="px-3 py-1.5 border border-[var(--border-strong)] hover:border-[var(--fg)] cursor-pointer"
                        >
                          {st === 'draft' ? 'Edit draft' : 'Revise'}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void onCancel(p.id)}
                          className="px-3 py-1.5 border border-[var(--border)] text-[var(--muted)] hover:text-[var(--fin-down)] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => loadIntoStudio(p, false)}
                      className="px-3 py-1.5 border border-[var(--border)] text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
                    >
                      Reuse
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </details>
    </div>
  );
}
