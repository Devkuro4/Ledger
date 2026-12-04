import React, { useEffect, useMemo, useState } from 'react';
import { GitCompare } from 'lucide-react';
import type { Workspace } from '../workspace';
import type { Paper } from '../paper';
import { matchPlans } from '../engine';
import { summary, reports } from '../workspace';
import { intelligence, disciplineGap } from '../intelligence';
import {
  behavior,
  externalGuard,
  replayDetails,
  riskCheck,
  defaultReviewSettings,
  decodeReviewSettings,
  editMatch,
} from '../review-model';
import { replayEvents } from '../visual-model';
import { ReplayChart } from './ReplayChart';

const fmt = (n: number | null | undefined, dp = 2) =>
  n === null || n === undefined || !Number.isFinite(n)
    ? '—'
    : n.toLocaleString('en-US', { minimumFractionDigits: n < 1000 ? dp : 0, maximumFractionDigits: dp });

const RING_COLORS = ['#ffffff', '#d4d4d8', '#a1a1aa', '#71717a'] as const;
const RING_OFFSETS = [0, -235.6, -471.2, -706.9] as const;

export function MirrorPage({
  w,
  onSaveTolerance,
  onEditMatch,
  onGoConnections,
}: {
  w: Workspace;
  onSaveTolerance: (value: number, expected: number) => Promise<void>;
  onEditMatch: (id: string, next: string | null, reason: string, expected: number) => Promise<void>;
  onGoConnections: () => void;
}) {
  const intel = intelligence(w);
  const pat = behavior(w);
  const allReports = reports(w);
  const currentTol = (w.reviewSettings ?? defaultReviewSettings()).tolerancePct;
  const [tol, setTol] = useState(currentTol);
  const [tolMsg, setTolMsg] = useState('');
  const [showCompare, setShowCompare] = useState(false);
  const [selectedAxis, setSelectedAxis] = useState<string>('Entry');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [activeId, setActiveId] = useState('');

  useEffect(() => {
    setTol(currentTol);
  }, [currentTol]);

  const filteredJournal = useMemo(
    () => allReports.filter((r) => sourceFilter === 'all' || r.execution.source === sourceFilter).slice().reverse(),
    [allReports, sourceFilter]
  );

  const activeRecord = filteredJournal.find((r) => r.execution.id === activeId) ?? filteredJournal[0] ?? null;
  const execution = activeRecord?.execution;
  const matchedPlan =
    activeRecord?.match.status === 'matched'
      ? w.plans.find((p) => p.id === activeRecord.match.candidates[0])
      : undefined;

  const checks = activeRecord?.result?.checks ?? [];
  const checkByName = (name: string) => checks.find((c) => c.name === name);
  const passed = checks.filter((c) => c.status === 'pass').length;
  const totalChecks = checks.length || 4;
  const stats = summary(w);
  const displayScore =
    activeRecord?.result?.score != null ? Math.round(activeRecord.result.score) : stats.score ?? 0;

  const statusText = useMemo(() => {
    if (!activeRecord?.result) return 'Awaiting evidence';
    if (activeRecord.result.coverage < 1) return `Provisional · ${passed} of ${totalChecks}`;
    return `Verified · ${passed} of ${totalChecks}`;
  }, [activeRecord, passed, totalChecks]);

  const entryDeltaPct =
    execution && matchedPlan && matchedPlan.entry
      ? ((execution.entry - matchedPlan.entry) / matchedPlan.entry) * 100
      : null;

  const checkCards = [
    {
      name: 'Entry',
      color: '#ffffff',
      value: execution ? fmt(execution.entry) : '—',
      sub:
        matchedPlan && entryDeltaPct != null
          ? `Plan ${fmt(matchedPlan.entry)} · ${entryDeltaPct >= 0 ? '+' : '−'}${Math.abs(entryDeltaPct).toFixed(2)}%`
          : checkByName('Entry')?.status === 'pass'
            ? 'Within planned entry zone'
            : 'Plan entry reference',
      passed: checkByName('Entry')?.status === 'pass',
      pos: { left: 48, top: 254 },
    },
    {
      name: 'Size',
      color: '#d4d4d8',
      value: execution ? fmt(execution.size, 2) : '—',
      sub: matchedPlan
        ? `Plan ${fmt(matchedPlan.size, 2)} · ${execution && Math.abs(execution.size - matchedPlan.size) < 0.001 ? 'exact' : checkByName('Size')?.status ?? 'checked'}`
        : 'Plan position size',
      passed: checkByName('Size')?.status === 'pass',
      pos: { left: 48, top: 384 },
    },
    {
      name: 'Leverage',
      color: '#a1a1aa',
      value: execution?.leverage != null ? `${execution.leverage}×` : '—',
      sub: matchedPlan
        ? `Plan ${matchedPlan.leverage}× · ${checkByName('Leverage')?.status === 'pass' ? 'on plan' : checkByName('Leverage')?.status ?? 'checked'}`
        : 'Plan leverage cap',
      passed: checkByName('Leverage')?.status === 'pass',
      pos: { left: 792, top: 84 },
    },
    {
      name: 'Exit',
      color: '#71717a',
      value: execution?.exit != null ? fmt(execution.exit) : '—',
      sub: (() => {
        const c = checkByName('Exit');
        if (!execution) return 'No exit recorded';
        if (execution.exitEvidence === 'unknown' || c?.status === 'unknown') {
          return matchedPlan
            ? `Manual close. Plan stop ${fmt(matchedPlan.stop)}. Unverified`
            : 'Manual close. Unverified';
        }
        return matchedPlan
          ? `Plan ${execution.exitEvidence === 'target' ? 'target' : 'stop'} ${fmt(execution.exitEvidence === 'target' ? matchedPlan.target : matchedPlan.stop)} · ${c?.status ?? 'verified'}`
          : 'Verified exit';
      })(),
      passed: checkByName('Exit')?.status === 'pass',
      pos: { left: 792, top: 214 },
    },
  ];

  // Prior-window comparison
  const prevScores = useMemo(() => {
    const half = Math.floor(allReports.length / 2);
    if (half < 2) return null;
    const prevRows = allReports.slice(0, half).filter((r) => r.result);
    const avg = (name: string) => {
      const chks = prevRows
        .map((r) => r.result?.checks.find((c) => c.name === name))
        .filter((c) => c && c.status !== 'unknown');
      if (!chks.length) return null;
      return Math.round((chks.filter((c) => c?.status === 'pass').length / chks.length) * 100);
    };
    return { Entry: avg('Entry'), Size: avg('Size'), Leverage: avg('Leverage'), Exit: avg('Exit') };
  }, [allReports]);

  const evidenceForAxis = useMemo(
    () =>
      allReports.filter((r) =>
        r.result?.checks.some((c) => c.name === selectedAxis && c.status !== 'unknown')
      ),
    [allReports, selectedAxis]
  );

  return (
    <>
      <div className="cx-stage">
        {/* Top-Left Title (left:48, top:26 relative to 66px topbar) */}
        <div className="cx-abs" style={{ left: 48, top: 26 }}>
          <div className="cx-k">Mirror · You vs. You</div>
          <div
            style={{
              fontSize: 34,
              fontWeight: 700,
              letterSpacing: '-0.02em',
              marginTop: 6,
              width: 300,
              lineHeight: 1.1,
            }}
          >
            {checks.length ? `You followed ${passed} of ${totalChecks} commitments` : 'Your commitment review'}
          </div>
        </div>

        {/* Center Segmented Ring SVG (left:360, top:74, 380x380) */}
        <svg
          className="cx-abs"
          style={{ left: 360, top: 74, width: 380, height: 380, maxWidth: '100%' }}
          viewBox="0 0 380 380"
          role="img"
          aria-label={`Four checks, ${passed} passed`}
        >
          <defs>
            <filter id="mr-b" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="9" />
            </filter>
          </defs>
          <circle cx="190" cy="190" r="150" fill="none" stroke="rgba(255,255,255,.08)" strokeWidth="16" />
          <g filter="url(#mr-b)" opacity=".8">
            {checkCards.map((card, i) =>
              card.passed ? (
                <circle
                  key={`glow-${card.name}`}
                  cx="190"
                  cy="190"
                  r="150"
                  fill="none"
                  stroke={RING_COLORS[i]}
                  strokeWidth="16"
                  strokeLinecap="round"
                  strokeDasharray="200 842.5"
                  strokeDashoffset={RING_OFFSETS[i]}
                  transform="rotate(-90 190 190)"
                />
              ) : null
            )}
          </g>
          {checkCards.map((card, i) => (
            <circle
              key={card.name}
              cx="190"
              cy="190"
              r="150"
              fill="none"
              stroke={RING_COLORS[i]}
              strokeWidth="16"
              strokeLinecap="round"
              strokeDasharray={`${card.passed ? 200 : 90} 842.5`}
              strokeDashoffset={RING_OFFSETS[i]}
              transform="rotate(-90 190 190)"
              style={{ cursor: 'pointer', opacity: selectedAxis === card.name ? 1 : 0.88 }}
              onClick={() => setSelectedAxis(card.name)}
            />
          ))}
        </svg>

        {/* Center Score Overlay (left:360, top:194, width:380) */}
        <div className="cx-abs" style={{ left: 360, top: 194, width: 380, textAlign: 'center', pointerEvents: 'none' }}>
          <div className="cx-t" style={{ fontSize: 92, fontWeight: 700, letterSpacing: '-0.04em', lineHeight: 1.05 }}>
            {activeRecord ? displayScore : '—'}
          </div>
          <div className="cx-k">{statusText}</div>
        </div>

        {/* 4 Floating Check Cards */}
        {checkCards.map((card) => (
          <button
            key={card.name}
            type="button"
            onClick={() => setSelectedAxis(card.name)}
            className="cx-g cx-abs text-left cursor-pointer transition-transform hover:scale-[1.01]"
            style={{
              left: card.pos.left,
              top: card.pos.top,
              width: 260,
              padding: '16px 18px',
              borderColor: selectedAxis === card.name ? 'rgba(255,255,255,0.34)' : undefined,
            }}
          >
            <div className="cx-k" style={{ color: card.color }}>
              {card.name}
            </div>
            <div className="cx-m" style={{ fontSize: 20, margin: '6px 0 4px', color: 'var(--cx-text)' }}>
              {card.value}
            </div>
            <div style={{ fontSize: 13, color: 'var(--cx-muted)', lineHeight: 1.4 }}>{card.sub}</div>
          </button>
        ))}
      </div>

      {/* Below-the-fold Mirror Evidence, Tolerance & Execution Journal */}
      <div className="cx-below-fold">
        <section className="cx-g space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="cx-k">Evidence for {selectedAxis}</div>
              <div className="text-xs text-[var(--cx-muted)] mt-0.5">
                {evidenceForAxis.length} records evaluated · Entry tolerance {tol}%
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {prevScores && (
                <button
                  type="button"
                  onClick={() => setShowCompare((v) => !v)}
                  aria-pressed={showCompare}
                  className={`cx-pill cx-pill-btn inline-flex items-center gap-1.5 ${showCompare ? 'on' : ''}`}
                >
                  <GitCompare size={13} /> Compare earlier
                </button>
              )}
              <select
                aria-label="Filter execution source"
                value={sourceFilter}
                onChange={(e) => {
                  setSourceFilter(e.target.value);
                  setActiveId('');
                }}
                className="cx-select !w-auto text-xs"
              >
                <option value="all">All sources</option>
                <option value="simulation">Paper simulation</option>
                <option value="solana">Solana</option>
                <option value="metatrader">MetaTrader</option>
              </select>
            </div>
          </div>

          {showCompare && prevScores && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              {intel.dimensions.map((d) => (
                <div key={d.name} className="border border-[var(--cx-line)] rounded-xl p-3">
                  <div className="cx-k">{d.name}</div>
                  <div className="cx-m text-base mt-1">{d.score ?? '—'}%</div>
                  <div className="text-[11px] text-[var(--cx-muted)]">
                    Earlier: {prevScores[d.name as keyof typeof prevScores] ?? '—'}%
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs cx-m">
            <div className="border border-[var(--cx-line)] rounded-xl p-2.5 flex justify-between">
              <span className="text-[var(--cx-muted)] font-sans">Unmatched</span>
              <span>{pat.unmatched}</span>
            </div>
            <div className="border border-[var(--cx-line)] rounded-xl p-2.5 flex justify-between">
              <span className="text-[var(--cx-muted)] font-sans">Ambiguous</span>
              <span>{pat.ambiguous}</span>
            </div>
            <div className="border border-[var(--cx-line)] rounded-xl p-2.5 flex justify-between">
              <span className="text-[var(--cx-muted)] font-sans">Leverage Over Plan</span>
              <span>{pat.leverage}</span>
            </div>
            <div className="border border-[var(--cx-line)] rounded-xl p-2.5 flex justify-between">
              <span className="text-[var(--cx-muted)] font-sans">Re-entry &lt;15m</span>
              <span>
                {pat.rapid} / {pat.lossOpportunities}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--cx-line)] text-xs">
            <div className="flex items-center gap-2">
              <span className="text-[var(--cx-muted)]">Entry tolerance (%)</span>
              <input
                type="number"
                min="0"
                max="10"
                step="0.05"
                value={tol}
                onChange={(e) => setTol(Number(e.target.value))}
                className="cx-input cx-m !w-24 !py-1"
              />
              <button
                type="button"
                onClick={async () => {
                  setTolMsg('');
                  try {
                    decodeReviewSettings({ tolerancePct: tol });
                    await onSaveTolerance(tol, currentTol);
                    setTolMsg('Saved.');
                  } catch (err) {
                    setTolMsg(err instanceof Error ? err.message : String(err));
                  }
                }}
                className="cx-pill cx-pill-btn"
              >
                Update
              </button>
              {tolMsg && <span className="cx-m text-[11px] text-[var(--cx-muted)]">{tolMsg}</span>}
            </div>
          </div>
        </section>

        <ExecutionJournalPanel
          w={w}
          rows={filteredJournal}
          activeRecord={activeRecord}
          sourceFilter={sourceFilter}
          onSourceFilter={(s) => {
            setSourceFilter(s);
            setActiveId('');
          }}
          onSelectId={setActiveId}
          onEditMatch={onEditMatch}
          onGoConnections={onGoConnections}
        />
      </div>
    </>
  );
}

export function ReplayPage({
  w,
  paper,
  initialExecution,
  onEditMatch,
  onGoConnections,
}: {
  w: Workspace;
  paper: Paper;
  initialExecution?: string;
  onEditMatch: (id: string, next: string | null, reason: string, expected: number) => Promise<void>;
  onGoConnections: () => void;
}) {
  const allReports = reports(w);
  const [sourceFilter, setSourceFilter] = useState('all');
  const [activeId, setActiveId] = useState(initialExecution ?? '');
  const [cursor, setCursor] = useState(3);
  const [playing, setPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState(850);

  const filtered = useMemo(
    () => allReports.filter((r) => sourceFilter === 'all' || r.execution.source === sourceFilter).slice().reverse(),
    [allReports, sourceFilter]
  );
  const active = filtered.find((r) => r.execution.id === activeId) ?? filtered[0] ?? null;
  const execution = active?.execution;
  const matchedPlan =
    active?.match.status === 'matched' ? w.plans.find((x) => x.id === active.match.candidates[0]) : undefined;

  const events = useMemo(
    () => (execution ? replayEvents(execution, matchedPlan, paper) : []),
    [execution, matchedPlan, paper]
  );

  // Build 5-step storyboard matching sample (step 4 of 5 = exit landed)
  const totalSteps = Math.max(5, events.length);
  const clampedCursor = Math.min(cursor, totalSteps - 1);

  useEffect(() => {
    setCursor(Math.min(3, totalSteps - 1));
    setPlaying(false);
  }, [execution?.id, totalSteps]);

  useEffect(() => {
    if (!playing) return;
    if (clampedCursor >= totalSteps - 1) {
      setPlaying(false);
      return;
    }
    const id = window.setTimeout(() => setCursor((c) => Math.min(totalSteps - 1, c + 1)), speedMs);
    return () => window.clearTimeout(id);
  }, [playing, clampedCursor, totalSteps, speedMs]);

  const targetPrice = matchedPlan?.target ?? (execution ? execution.entry * 1.06 : 159);
  const entryPrice = matchedPlan?.entry ?? execution?.entry ?? 150;
  const stopPrice = matchedPlan?.stop ?? (execution ? execution.entry * 0.98 : 147);
  const exitPrice = execution?.exit ?? stopPrice;

  // Map step index (0..4) to scrub X across the 1100px SVG
  const stepXs = [40, 320, 590, 850, 1060];
  const scrubX = stepXs[Math.min(clampedCursor, stepXs.length - 1)] ?? 850;
  const timelineXs = [40, 230, 420, 600, 790];
  const lineEndX = timelineXs[Math.min(clampedCursor, timelineXs.length - 1)] ?? 600;

  // Dynamic polyline shaped around entry -> peak -> exit/stop
  const exitY = useMemo(() => {
    const span = Math.max(Math.abs(targetPrice - stopPrice), 0.0001);
    const ratio = (targetPrice - exitPrice) / span;
    return Math.max(60, Math.min(350, Math.round(60 + ratio * 270)));
  }, [targetPrice, stopPrice, exitPrice]);

  const polylinePoints = `40,260 130,240 220,255 320,210 410,185 500,150 590,165 680,205 770,260 850,${exitY} 930,${Math.min(360, exitY + 15)} 1060,${Math.min(365, exitY + 20)}`;

  const entryDeltaPct =
    execution && matchedPlan && matchedPlan.entry
      ? ((execution.entry - matchedPlan.entry) / matchedPlan.entry) * 100
      : 0.08;

  const exitDistancePct =
    execution?.exit != null && stopPrice
      ? Math.abs(((execution.exit - stopPrice) / stopPrice) * 100)
      : 0.3;

  const headline = useMemo(() => {
    if (!execution) return { lead: 'Execution', accent: 'replay' };
    if (clampedCursor === 0) return { lead: 'Plan committed', accent: `${execution.market}` };
    if (clampedCursor === 1) return { lead: 'Entry filled', accent: 'on plan' };
    if (clampedCursor === 2) return { lead: 'Position held', accent: 'within rules' };
    if (clampedCursor === 3) {
      if (execution.exitEvidence === 'target') return { lead: 'Exit landed', accent: 'on your target' };
      if (execution.exitEvidence === 'stop') return { lead: 'Exit landed', accent: 'on your stop' };
      return { lead: 'Position closed', accent: execution.exit != null ? `at ${fmt(execution.exit)}` : 'recorded' };
    }
    const r = active?.result;
    return {
      lead: 'Review complete ·',
      accent: r ? `${r.score ?? '—'}/100` : 'audited',
    };
  }, [execution, clampedCursor, active?.result]);

  const d = execution ? replayDetails(matchedPlan, execution) : null;
  const risk = execution ? riskCheck(execution, matchedPlan) : null;
  const gap = execution && matchedPlan ? disciplineGap(matchedPlan, execution) : null;

  return (
    <>
      <div className="cx-stage">
        {/* Top-Left Title (left:48, top:26 relative to 66px topbar) */}
        <div className="cx-abs" style={{ left: 48, top: 26 }}>
          <div className="cx-k">
            Replay · step {clampedCursor + 1} of {totalSteps}
          </div>
          <div style={{ fontSize: 36, fontWeight: 700, letterSpacing: '-0.02em', marginTop: 6 }}>
            {headline.lead} <span className="cx-t">{headline.accent}</span>
          </div>
        </div>

        {/* Full-Width Price + Plan Reference Chart (left:0, top:84, 1100x380) */}
        <svg
          className="cx-abs w-full"
          style={{ left: 0, top: 84, height: 380 }}
          viewBox="0 0 1100 380"
          role="img"
          aria-label="Price with plan lines and execution markers"
        >
          <defs>
            <linearGradient id="rp-s" x1="0" x2="1">
              <stop offset="0" stopColor="#71717a" />
              <stop offset="1" stopColor="#ffffff" />
            </linearGradient>
            <linearGradient id="rp-f" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#fff" stopOpacity=".22" />
              <stop offset="1" stopColor="#fff" stopOpacity="0" />
            </linearGradient>
            <filter id="rp-b" x="-5%" y="-30%" width="110%" height="160%">
              <feGaussianBlur stdDeviation="7" />
            </filter>
          </defs>
          <g strokeWidth="1.2" strokeDasharray="6 5">
            <line x1="0" y1="60" x2="1100" y2="60" stroke="#e4e4e7" opacity=".7" />
            <line x1="0" y1="210" x2="1100" y2="210" stroke="#a1a1aa" />
            <line x1="0" y1="330" x2="1100" y2="330" stroke="#71717a" />
          </g>
          <g fontFamily="JetBrains Mono, monospace" fontSize="11" fill="#a1a1aa">
            <text x="48" y="52">PLAN TARGET {fmt(targetPrice)}</text>
            <text x="48" y="202">PLAN ENTRY {fmt(entryPrice)}</text>
            <text x="48" y="322">PLAN STOP {fmt(stopPrice)}</text>
          </g>
          <polyline points={polylinePoints} fill="none" stroke="#fff" strokeWidth="7" opacity=".45" filter="url(#rp-b)" />
          <polyline points={polylinePoints} fill="none" stroke="#fff" strokeWidth="2.5" />
          {scrubX < 1100 && <rect x={scrubX} y="0" width={1100 - scrubX} height="380" fill="var(--cx-shroud, #050505)" opacity=".72" />}
          <line x1={scrubX} y1="0" x2={scrubX} y2="380" stroke="#fff" strokeWidth="1.5" />
          {scrubX >= 320 && <path d="M320 196l11 18h-22z" fill="#fff" />}
          {scrubX >= 850 && <circle cx="850" cy={exitY} r="9" fill="#050505" stroke="#fff" strokeWidth="2.5" />}
        </svg>

        {/* Floating Entry & Exit Callouts */}
        <div className="cx-g cx-abs" style={{ left: 300, top: 342, width: 190, padding: '10px 14px' }}>
          <div className="cx-k">Entry</div>
          <div className="cx-m" style={{ fontSize: 16 }}>
            {fmt(execution?.entry ?? 150.12)} · {entryDeltaPct >= 0 ? '+' : '−'}
            {Math.abs(entryDeltaPct).toFixed(2)}%
          </div>
        </div>

        <div className="cx-g cx-abs" style={{ left: 600, top: 404, width: 230, padding: '10px 14px' }}>
          <div className="cx-k">Exit</div>
          <div className="cx-m" style={{ fontSize: 16 }}>
            {execution?.exit != null ? fmt(execution.exit) : '—'} ·{' '}
            {execution?.exitEvidence === 'unknown' ? 'manual' : `within ${Math.max(0.1, exitDistancePct).toFixed(1)}%`}
          </div>
        </div>

        {/* Bottom Scrub Bar (left:48, top:482, width:1004, height:58) */}
        <div
          className="cx-g cx-abs"
          style={{
            left: 48,
            top: 482,
            width: 1004,
            height: 58,
            padding: '0 18px',
            borderRadius: 99,
            display: 'flex',
            alignItems: 'center',
            gap: 18,
          }}
        >
          <button
            type="button"
            className="cx-btn"
            aria-label={playing ? 'Pause replay' : 'Play replay'}
            onClick={() => {
              if (clampedCursor >= totalSteps - 1) setCursor(0);
              setPlaying((p) => !p);
            }}
          >
            {playing ? 'Pause' : 'Play'}
          </button>
          <svg width="100%" height="24" viewBox="0 0 800 24" className="cursor-pointer" aria-label="Replay timeline">
            <line x1="0" y1="12" x2="800" y2="12" stroke="rgba(255,255,255,.2)" strokeWidth="2" />
            <line x1="0" y1="12" x2={lineEndX} y2="12" stroke="#fff" strokeWidth="2" />
            {timelineXs.map((cx, i) => {
              const activeNode = i === clampedCursor;
              const done = i <= clampedCursor;
              return (
                <circle
                  key={cx}
                  cx={cx}
                  cy="12"
                  r={activeNode ? 8 : 5}
                  fill={done ? '#fff' : '#52525b'}
                  onClick={() => {
                    setPlaying(false);
                    setCursor(i);
                  }}
                />
              );
            })}
          </svg>
        </div>
      </div>

      {/* Below-the-fold Execution Selector, Historical Candles & Gap Audit */}
      <div className="cx-below-fold">
        <section className="cx-g flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <select
              aria-label="Execution source"
              value={sourceFilter}
              onChange={(e) => {
                setSourceFilter(e.target.value);
                setActiveId('');
              }}
              className="cx-select !w-auto"
            >
              <option value="all">All sources</option>
              <option value="simulation">Paper simulation</option>
              <option value="solana">Solana</option>
              <option value="metatrader">MetaTrader</option>
            </select>
            {execution && (
              <select
                aria-label="Execution"
                value={execution.id}
                onChange={(e) => setActiveId(e.target.value)}
                className="cx-select cx-m !w-auto max-w-full"
              >
                {filtered.map(({ execution: e, match: m }) => (
                  <option key={e.id} value={e.id}>
                    {e.market} · {e.side.toUpperCase()} · {new Date(e.openedAt).toLocaleDateString()} ({m.status})
                  </option>
                ))}
              </select>
            )}
          </div>
          <div className="flex items-center gap-1.5 text-xs cx-m">
            {[
              [1400, '0.5x'],
              [850, '1x'],
              [420, '2x'],
            ].map(([ms, label]) => (
              <button
                key={label}
                type="button"
                onClick={() => setSpeedMs(Number(ms))}
                aria-pressed={speedMs === ms}
                className={`cx-pill cx-pill-btn !py-1 !px-2.5 ${speedMs === ms ? 'on' : ''}`}
              >
                {label}
              </button>
            ))}
          </div>
        </section>

        {execution && (
          <details className="cx-details">
            <summary>
              <span>Historical spot chart &amp; discipline gap audit</span>
              <span className="cx-k">{execution.market} · {risk?.status ?? 'checked'}</span>
            </summary>
            <div className="space-y-4">
              <ReplayChart
                execution={execution}
                plan={matchedPlan}
                events={events}
                cursor={Math.min(clampedCursor, Math.max(0, events.length - 1))}
                onSelect={(idx) => {
                  setPlaying(false);
                  setCursor(Math.min(totalSteps - 1, idx));
                }}
              />
              {d && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs cx-m">
                  <div className="border border-[var(--cx-line)] rounded-xl p-3">
                    <div className="cx-k">Planned Entry</div>
                    <div className="mt-1">{fmt(d.plannedEntry)}</div>
                  </div>
                  <div className="border border-[var(--cx-line)] rounded-xl p-3">
                    <div className="cx-k">Actual Entry</div>
                    <div className="mt-1">{fmt(d.actualEntry)}</div>
                  </div>
                  <div className="border border-[var(--cx-line)] rounded-xl p-3">
                    <div className="cx-k">Discipline Gap</div>
                    <div className="mt-1">
                      {gap ? `${gap.gap >= 0 ? '+' : '−'}$${Math.abs(gap.gap).toFixed(2)}` : 'Unmatched'}
                    </div>
                  </div>
                  <div className="border border-[var(--cx-line)] rounded-xl p-3">
                    <div className="cx-k">Risk Check</div>
                    <div className="mt-1 uppercase">{risk?.status ?? 'unknown'}</div>
                  </div>
                </div>
              )}
            </div>
          </details>
        )}

        <ExecutionJournalPanel
          w={w}
          rows={filtered}
          activeRecord={active}
          sourceFilter={sourceFilter}
          onSourceFilter={(s) => {
            setSourceFilter(s);
            setActiveId('');
          }}
          onSelectId={setActiveId}
          onEditMatch={onEditMatch}
          onGoConnections={onGoConnections}
        />
      </div>
    </>
  );
}

function ExecutionJournalPanel({
  w,
  rows,
  activeRecord,
  sourceFilter,
  onSourceFilter,
  onSelectId,
  onEditMatch,
  onGoConnections,
}: {
  w: Workspace;
  rows: ReturnType<typeof reports>;
  activeRecord: ReturnType<typeof reports>[number] | null;
  sourceFilter: string;
  onSourceFilter: (s: string) => void;
  onSelectId: (id: string) => void;
  onEditMatch: (id: string, next: string | null, reason: string, expected: number) => Promise<void>;
  onGoConnections: () => void;
}) {
  const [choice, setChoice] = useState('');
  const [reason, setReason] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const e = activeRecord?.execution;
  const m = activeRecord?.match;
  const matchedPlan = m?.status === 'matched' ? w.plans.find((x) => x.id === m.candidates[0]) : undefined;
  const candidates = e ? matchPlans({ ...e, planId: undefined, matchOverride: undefined }, w.plans).candidates : [];
  const g = e ? externalGuard(w, e, matchedPlan) : null;

  useEffect(() => {
    setChoice(matchedPlan?.id || '');
    setReason('');
    setMsg('');
  }, [e?.id, matchedPlan?.id]);

  return (
    <section className="cx-g space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="cx-k">Audited Execution Journal ({rows.length})</div>
        <select
          value={sourceFilter}
          onChange={(ev) => onSourceFilter(ev.target.value)}
          className="cx-select !w-auto text-xs"
        >
          <option value="all">All sources</option>
          <option value="simulation">Paper simulation</option>
          <option value="solana">Solana</option>
          <option value="metatrader">MetaTrader</option>
        </select>
      </div>

      {!rows.length ? (
        <div className="py-5 text-center space-y-2 text-xs">
          <p className="text-[var(--cx-muted)]">No executions recorded for this filter.</p>
          <button type="button" onClick={onGoConnections} className="cx-pill cx-pill-btn">
            Open Connections
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 divide-y divide-[var(--cx-line)] border border-[var(--cx-line)] rounded-xl max-h-72 overflow-y-auto">
            {rows.map(({ execution: rowE, match: rowM }) => (
              <button
                key={rowE.id}
                type="button"
                onClick={() => onSelectId(rowE.id)}
                className={`w-full text-left px-3 py-2.5 text-xs cursor-pointer transition-colors ${
                  e?.id === rowE.id ? 'bg-white/10 font-semibold' : 'hover:bg-white/5'
                }`}
              >
                <div className="flex justify-between">
                  <span>
                    {rowE.market} · <span className="uppercase">{rowE.side}</span>
                  </span>
                  <span className="cx-m text-[11px] text-[var(--cx-muted)]">{rowM.status}</span>
                </div>
                <div className="cx-m text-[10px] text-[var(--cx-muted)] mt-0.5">
                  {rowE.source} · {new Date(rowE.openedAt).toLocaleString()}
                </div>
              </button>
            ))}
          </div>

          {e && (
            <div className="lg:col-span-7 border border-[var(--cx-line)] rounded-xl p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between border-b border-[var(--cx-line)] pb-2">
                <strong className="text-sm">
                  {e.market} · {activeRecord?.result?.verdict.replaceAll('_', ' ') || m?.status}
                </strong>
                <span className="cx-m text-[var(--cx-muted)]">{e.source}</span>
              </div>

              {activeRecord?.result && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 cx-m text-[11px]">
                  {activeRecord.result.checks.map((c) => (
                    <div key={c.name} className="border border-[var(--cx-line)] rounded-lg p-2">
                      <div className="text-[var(--cx-muted)] font-sans">{c.name}</div>
                      <div className="mt-0.5 uppercase font-semibold">{c.status}</div>
                    </div>
                  ))}
                </div>
              )}

              {g && (
                <div className="text-[11px] text-[var(--cx-muted)]">
                  Historical Guard {g.version === null ? '' : `v${g.version}`}:{' '}
                  {g.violations.join(' · ') || 'No confirmed rule breaches'}
                </div>
              )}

              {e.source !== 'simulation' && (
                <details className="border-t border-[var(--cx-line)] pt-3 space-y-2">
                  <summary className="cursor-pointer font-medium">Audited plan association ({m?.status})</summary>
                  <div className="mt-2 space-y-2">
                    <select
                      value={choice}
                      onChange={(ev) => setChoice(ev.target.value)}
                      className="cx-select cx-m text-xs"
                    >
                      <option value="">Mark unmatched</option>
                      {candidates.map((id: string) => {
                        const q = w.plans.find((x) => x.id === id);
                        return q ? (
                          <option key={id} value={id}>
                            {q.market} · {q.committedAt} · {q.entry}
                          </option>
                        ) : null;
                      })}
                    </select>
                    <textarea
                      value={reason}
                      maxLength={500}
                      onChange={(ev) => setReason(ev.target.value)}
                      placeholder="Audit reason for changing plan association"
                      className="cx-textarea text-xs"
                    />
                    <button
                      type="button"
                      disabled={busy || !reason.trim()}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          await onEditMatch(e.id, choice || null, reason, e.matchHistory?.length ?? 0);
                          setReason('');
                          setMsg('Audited correction saved.');
                        } catch (err) {
                          setMsg(err instanceof Error ? err.message : String(err));
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="cx-btn !py-2 !px-4 text-xs"
                    >
                      Save audited correction
                    </button>
                    {msg && <p className="cx-m text-[11px]">{msg}</p>}
                  </div>
                </details>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

export { editMatch };
