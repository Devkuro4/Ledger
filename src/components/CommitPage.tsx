import React, { useMemo, useState } from 'react';
import { ArrowUpRight, RotateCcw, SlidersHorizontal } from 'lucide-react';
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

const fmt = (v: number | null | undefined) =>
  v == null || !Number.isFinite(v)
    ? '—'
    : v.toLocaleString('en-US', { minimumFractionDigits: v < 1000 ? 2 : 0, maximumFractionDigits: 2 });

const DEFAULT_FORM = {
  platform: 'simulation' as Platform,
  accountId: 'preview',
  market: 'SOL-PERP',
  side: 'long' as 'long' | 'short',
  entryMin: '150',
  entryMax: '150',
  stop: '147',
  target: '159',
  size: '1.00',
  leverage: '3',
  unitMultiplier: '1',
  riskLimit: '25',
  mood: 'focused' as Mood | '',
  setup: '',
  expiresHours: '24',
  rationale: 'Reclaim of range low',
};

function formatLockDuration(hoursStr: string): string {
  const h = Math.max(0, Math.round(Number(hoursStr) || 0));
  return `${String(h).padStart(2, '0')}:00:00`;
}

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
  const [editingInline, setEditingInline] = useState(false);
  const [filter, setFilter] = useState<'all' | 'committed' | 'draft' | 'history'>('all');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const candidate: Plan = useMemo(() => {
    const eMin = Number(form.entryMin);
    const eMax = Number(form.entryMax);
    const entry =
      Number.isFinite(eMin) && Number.isFinite(eMax) ? (eMin + eMax) / 2 : Number(form.entryMin) || 0;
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
      rationale: form.rationale.trim() || 'Reclaim of range low',
      committedAt: new Date(now).toISOString(),
      expiresAt: expH > 0 ? new Date(now + expH * 3600000).toISOString() : undefined,
      ...(supersedes ? { supersedes } : {}),
    };
  }, [form, supersedes]);

  const issues = useMemo(() => commitmentIssues(candidate), [candidate]);
  const metrics = useMemo(() => plannedMetrics(candidate), [candidate]);

  // Calculate exact pixel-aligned ladder geometry (matching TARGET y=40, ENTRY y=310, STOP y=400 for 3:1)
  const ladder = useMemo(() => {
    const rewardDist = Math.abs(candidate.target - candidate.entry);
    const riskDist = Math.abs(candidate.entry - candidate.stop);
    const total = Math.max(rewardDist + riskDist, 0.0001);
    const spanY = 360; // 40 to 400
    const rewardH = Math.max(85, Math.min(275, Math.round((rewardDist / total) * spanY)));
    const targetY = 40;
    const entryY = targetY + rewardH;
    const stopY = 400;
    const rewardUnit = candidate.side === 'long' ? candidate.target - candidate.entry : candidate.entry - candidate.target;
    const riskUnit = candidate.side === 'long' ? candidate.entry - candidate.stop : candidate.stop - candidate.entry;
    const ratio = metrics.ratio;
    const ratioStr =
      ratio == null
        ? '—'
        : Math.abs(ratio - Math.round(ratio)) < 0.05
          ? `${Math.round(ratio)} : 1`
          : `${ratio.toFixed(1)} : 1`;
    return {
      targetY,
      entryY,
      stopY,
      rewardMidY: Math.round((targetY + entryY) / 2) + 5,
      riskMidY: Math.round((entryY + stopY) / 2) + 10,
      rewardUnit,
      riskUnit,
      ratioStr,
    };
  }, [candidate.target, candidate.entry, candidate.stop, candidate.side, metrics.ratio]);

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

  // Hatching lines from entryY+30 down to stopY
  const hatchPaths = useMemo(() => {
    const paths: string[] = [];
    const yStart = ladder.entryY + 30;
    for (let x = 170; x <= 620; x += 30) {
      paths.push(`M${x} ${yStart}l30 30`);
    }
    return paths.join('');
  }, [ladder.entryY]);

  return (
    <>
      <div className="cx-stage">
        {/* Top-Left Title (left:48, top:26 relative to 66px topbar) */}
        <div className="cx-abs" style={{ left: 48, top: 26 }}>
          <div className="cx-k">Commit · price ladder</div>
          <div style={{ fontSize: 36, fontWeight: 700, letterSpacing: '-0.02em', marginTop: 6 }}>
            {candidate.market}{' '}
            <span className="cx-t capitalize">{candidate.side}</span>
          </div>
        </div>

        {/* Left Interactive Price Ladder SVG (left:0, top:84, 720x490) */}
        <svg
          className="cx-abs"
          style={{ left: 0, top: 84, width: 720, height: 490, maxWidth: '100%' }}
          viewBox="0 0 720 490"
          role="img"
          aria-label={`Target ${fmt(candidate.target)}, entry ${fmt(candidate.entry)}, stop ${fmt(candidate.stop)}`}
        >
          <defs>
            <linearGradient id="cm-s" x1="0" x2="1">
              <stop offset="0" stopColor="#71717a" />
              <stop offset="1" stopColor="#ffffff" />
            </linearGradient>
            <linearGradient id="cm-f" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#fff" stopOpacity=".22" />
              <stop offset="1" stopColor="#fff" stopOpacity="0" />
            </linearGradient>
            <filter id="cm-b" x="-5%" y="-30%" width="110%" height="160%">
              <feGaussianBlur stdDeviation="7" />
            </filter>
          </defs>
          <rect x="170" y={ladder.targetY} width="500" height={ladder.entryY - ladder.targetY} fill="url(#cm-f)" />
          <g stroke="#fff" strokeWidth="1" opacity=".18">
            <path d={hatchPaths} />
          </g>
          <line x1="170" y1={ladder.targetY} x2="670" y2={ladder.targetY} stroke="#fff" strokeWidth="6" opacity=".5" filter="url(#cm-b)" />
          <line x1="170" y1={ladder.targetY} x2="670" y2={ladder.targetY} stroke="#fff" strokeWidth="2" />
          <line x1="170" y1={ladder.entryY} x2="670" y2={ladder.entryY} stroke="#d4d4d8" strokeWidth="1.5" />
          <line x1="170" y1={ladder.stopY} x2="670" y2={ladder.stopY} stroke="#a1a1aa" strokeWidth="1.5" strokeDasharray="6 5" />
          <circle cx="170" cy={ladder.entryY} r="8" fill="#fff" />
          <g fontFamily="JetBrains Mono, monospace" fontSize="14" fill="currentColor">
            <text x="48" y={ladder.targetY + 6}>
              TARGET {fmt(candidate.target)}
            </text>
            <text x="48" y={ladder.entryY + 6}>
              ENTRY {fmt(candidate.entry)}
            </text>
            <text x="48" y={ladder.stopY + 6} fill="#a1a1aa">
              STOP {fmt(candidate.stop)}
            </text>
            <text x="200" y={ladder.rewardMidY} fill="#d4d4d8">
              Reward +{fmt(Math.max(0, ladder.rewardUnit))}
            </text>
            <text x="200" y={ladder.riskMidY} fill="#a1a1aa">
              Risk −{fmt(Math.max(0, ladder.riskUnit))}
            </text>
            <text x="520" y={ladder.rewardMidY} fontSize="40" fontWeight="700">
              {ladder.ratioStr}
            </text>
          </g>
        </svg>

        {/* Top-Right Plan Card (left:740, top:34, width:312, height:250) */}
        <div className="cx-g cx-abs" style={{ left: 740, top: 34, width: 312, minHeight: 250 }}>
          <div className="flex items-center justify-between">
            <div className="cx-k">{supersedes ? 'Revise plan' : 'Plan'}</div>
            <button
              type="button"
              onClick={() => setEditingInline((v) => !v)}
              className="text-[11px] text-[var(--cx-muted)] hover:text-[var(--cx-text)] inline-flex items-center gap-1 bg-transparent border-0 p-0 cursor-pointer"
            >
              <SlidersHorizontal size={11} />
              {editingInline ? 'Done' : 'Edit'}
            </button>
          </div>
          {!editingInline ? (
            <div style={{ marginTop: 6 }}>
              <div className="cx-r cx-m">
                <span style={{ color: 'var(--cx-muted)' }}>Size</span>
                <span>{Number(form.size || 0).toFixed(2)}</span>
              </div>
              <div className="cx-r cx-m">
                <span style={{ color: 'var(--cx-muted)' }}>Leverage</span>
                <span>{form.leverage}×</span>
              </div>
              <div className="cx-r cx-m">
                <span style={{ color: 'var(--cx-muted)' }}>Account</span>
                <span>{form.platform === 'simulation' ? 'preview' : form.accountId || form.platform}</span>
              </div>
              <div className="cx-r">
                <span style={{ color: 'var(--cx-muted)' }}>Rationale</span>
                <span className="truncate max-w-[165px] text-right">{form.rationale || 'Reclaim of range low'}</span>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2 mt-2 text-xs">
              <label className="space-y-0.5">
                <span className="text-[10px] text-[var(--cx-muted)]">Market</span>
                <input
                  className="cx-input cx-m !py-1.5"
                  value={form.market}
                  onChange={(e) => setForm({ ...form, market: e.target.value })}
                />
              </label>
              <label className="space-y-0.5">
                <span className="text-[10px] text-[var(--cx-muted)]">Side</span>
                <select
                  className="cx-select !py-1.5"
                  value={form.side}
                  onChange={(e) => setForm({ ...form, side: e.target.value as 'long' | 'short' })}
                >
                  <option value="long">Long</option>
                  <option value="short">Short</option>
                </select>
              </label>
              <label className="space-y-0.5">
                <span className="text-[10px] text-[var(--cx-muted)]">Entry</span>
                <input
                  type="number"
                  step="any"
                  className="cx-input cx-m !py-1.5"
                  value={form.entryMin}
                  onChange={(e) => setForm({ ...form, entryMin: e.target.value, entryMax: e.target.value })}
                />
              </label>
              <label className="space-y-0.5">
                <span className="text-[10px] text-[var(--cx-muted)]">Target</span>
                <input
                  type="number"
                  step="any"
                  className="cx-input cx-m !py-1.5"
                  value={form.target}
                  onChange={(e) => setForm({ ...form, target: e.target.value })}
                />
              </label>
              <label className="space-y-0.5">
                <span className="text-[10px] text-[var(--cx-muted)]">Stop</span>
                <input
                  type="number"
                  step="any"
                  className="cx-input cx-m !py-1.5"
                  value={form.stop}
                  onChange={(e) => setForm({ ...form, stop: e.target.value })}
                />
              </label>
              <label className="space-y-0.5">
                <span className="text-[10px] text-[var(--cx-muted)]">Size / Lev</span>
                <div className="flex gap-1">
                  <input
                    type="number"
                    step="any"
                    className="cx-input cx-m !py-1.5"
                    value={form.size}
                    onChange={(e) => setForm({ ...form, size: e.target.value })}
                  />
                  <input
                    type="number"
                    step="1"
                    min="1"
                    className="cx-input cx-m !py-1.5 w-14"
                    value={form.leverage}
                    onChange={(e) => setForm({ ...form, leverage: e.target.value })}
                  />
                </div>
              </label>
            </div>
          )}
        </div>

        {/* Bottom-Right Commitment Lock Card (left:740, top:304, width:312, height:224) */}
        <div className="cx-g cx-abs" style={{ left: 740, top: 304, width: 312, minHeight: 224, textAlign: 'center' }}>
          <div className="cx-k">Commitment lock</div>
          <div className="cx-m" style={{ fontSize: 42, fontWeight: 500, margin: '12px 0 4px' }}>
            {formatLockDuration(form.expiresHours)}
          </div>
          <div style={{ fontSize: 12, color: 'var(--cx-muted)', marginBottom: 18 }}>
            Loosening rules is blocked. Safe exits stay open.
          </div>
          <button
            type="button"
            disabled={busy || saving || issues.length > 0}
            onClick={() => void submitPlan(false)}
            className="cx-btn"
          >
            {saving ? 'Committing…' : 'Commit plan'}
          </button>
          {error && <p className="mt-2 text-[11px] text-[var(--fin-down)]">{error}</p>}
          {!error && issues.length > 0 && <p className="mt-2 text-[11px] text-[var(--fin-warn)]">{issues[0]}</p>}
        </div>
      </div>

      {/* Below-the-fold full controls & plan history */}
      <div className="cx-below-fold">
        <details className="cx-details">
          <summary>
            <span>Configure blueprint parameters &amp; draft options</span>
            <span className="cx-k">{candidate.market} · {candidate.side}</span>
          </summary>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-[11px] text-[var(--cx-muted)]">Venue</span>
              <select
                className="cx-select"
                value={form.platform}
                onChange={(e) => setForm({ ...form, platform: e.target.value as Platform })}
              >
                <option value="simulation">Paper simulation</option>
                <option value="solana">Solana</option>
                <option value="metatrader">MetaTrader</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-[var(--cx-muted)]">Entry Min</span>
              <input
                type="number"
                step="any"
                className="cx-input cx-m"
                value={form.entryMin}
                onChange={(e) => setForm({ ...form, entryMin: e.target.value })}
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-[var(--cx-muted)]">Entry Max</span>
              <input
                type="number"
                step="any"
                className="cx-input cx-m"
                value={form.entryMax}
                onChange={(e) => setForm({ ...form, entryMax: e.target.value })}
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-[var(--cx-muted)]">Valid For (hrs)</span>
              <input
                type="number"
                min="0"
                step="1"
                className="cx-input cx-m"
                value={form.expiresHours}
                onChange={(e) => setForm({ ...form, expiresHours: e.target.value })}
              />
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="text-[11px] text-[var(--cx-muted)]">Rationale</span>
              <input
                type="text"
                maxLength={240}
                className="cx-input"
                value={form.rationale}
                onChange={(e) => setForm({ ...form, rationale: e.target.value })}
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-[var(--cx-muted)]">Mood</span>
              <select
                className="cx-select"
                value={form.mood}
                onChange={(e) => setForm({ ...form, mood: e.target.value as Mood | '' })}
              >
                <option value="focused">Focused</option>
                <option value="calm">Calm</option>
                <option value="anxious">Anxious</option>
                <option value="frustrated">Frustrated</option>
                <option value="excited">Excited</option>
                <option value="tired">Tired</option>
              </select>
            </label>
            <div className="flex items-end gap-2">
              <button
                type="button"
                disabled={busy || saving}
                onClick={() => void submitPlan(true)}
                className="cx-pill cx-pill-btn w-full py-2"
              >
                Save draft
              </button>
              {supersedes && (
                <button
                  type="button"
                  onClick={() => setSupersedes(undefined)}
                  className="cx-pill cx-pill-btn py-2"
                  title="Cancel revision"
                >
                  <RotateCcw size={13} />
                </button>
              )}
            </div>
          </div>
        </details>

        <section className="cx-g">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div className="cx-k">Saved commitments ({filteredPlans.length})</div>
            <div className="flex flex-wrap gap-1.5">
              {(['all', 'committed', 'draft', 'history'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  aria-pressed={filter === f}
                  onClick={() => setFilter(f)}
                  className={`cx-pill cx-pill-btn capitalize ${filter === f ? 'on' : ''}`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>
          {filteredPlans.length ? (
            <div>
              {filteredPlans.map((p) => {
                const st = planState(p, plans, executions, paper.positions);
                return (
                  <div key={p.id} className="cx-r flex-wrap">
                    <div className="min-w-0">
                      <span className="font-semibold">{p.market}</span>{' '}
                      <span className="capitalize text-[var(--cx-muted)]">{p.side}</span>
                      <span className="cx-m text-xs text-[var(--cx-muted)] ml-3">
                        Entry {fmt(p.entry)} · Stop {fmt(p.stop)} · Target {fmt(p.target)} · {p.size} @ {p.leverage}×
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="cx-pill capitalize !py-1 !px-2.5 text-[11px]">{st}</span>
                      {st === 'committed' && (p.platform ?? 'simulation') === 'simulation' && (
                        <button
                          type="button"
                          onClick={() => onTrade(p.id)}
                          className="cx-pill cx-pill-btn on !py-1 !px-3 text-[11px] inline-flex items-center gap-1"
                        >
                          Trade <ArrowUpRight size={12} />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => loadIntoStudio(p, st === 'committed')}
                        className="cx-pill cx-pill-btn !py-1 !px-2.5 text-[11px]"
                      >
                        {st === 'committed' ? 'Revise' : 'Clone'}
                      </button>
                      {(st === 'committed' || st === 'draft') && (
                        <button
                          type="button"
                          onClick={() => void onCancel(p.id)}
                          className="cx-pill cx-pill-btn !py-1 !px-2.5 text-[11px]"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-[var(--cx-muted)] py-3">No commitments match this filter.</p>
          )}
        </section>
      </div>
    </>
  );
}
