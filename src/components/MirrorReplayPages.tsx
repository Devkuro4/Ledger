import {entrySignal,signalText} from '../behavior-signals';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, GitCompare, Pause, Play } from 'lucide-react';
import type { Workspace } from '../workspace';
import type { Paper } from '../paper';
import { matchPlans } from '../engine';
import { reports, summary } from '../workspace';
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
  initialExecution,
  onSelectExecution,
  onSaveTolerance,
  onEditMatch,
  onGoConnections,
  onInspectReplay,
  onOpenLantern,
}: {
  w: Workspace;
  initialExecution?: string;
  onSelectExecution: (id: string) => void;
  onSaveTolerance: (value: number, expected: number) => Promise<void>;
  onEditMatch: (id: string, next: string | null, reason: string, expected: number) => Promise<void>;
  onGoConnections: () => void;
  onInspectReplay?: (executionId: string) => void;
  onOpenLantern?: () => void;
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
  const [activeId, setActiveId] = useState(initialExecution ?? '');

  useEffect(() => {
    if (initialExecution) setActiveId(initialExecution);
  }, [initialExecution]);

  useEffect(() => {
    setTol(currentTol);
  }, [currentTol]);

  const filteredJournal = useMemo(
    () => allReports.filter((r) => sourceFilter === 'all' || r.execution.source === sourceFilter).slice().reverse(),
    [allReports, sourceFilter]
  );

  const overall = summary(w, filteredJournal);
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
  const completeChecks = activeRecord?.result?.coverage === 1;
  const displayScore = completeChecks && activeRecord?.result?.score != null
    ? String(Math.round(activeRecord.result.score))
    : checks.length ? `${passed}/${totalChecks}` : '—';
  const statusText = completeChecks ? 'Adherence score' : checks.length ? 'Incomplete evidence' : 'No score';

  const entryDeltaPct =
    execution && matchedPlan && matchedPlan.entry
      ? ((execution.entry - matchedPlan.entry) / matchedPlan.entry) * 100
      : null;

  const activeGap = execution && matchedPlan ? disciplineGap(matchedPlan, execution) : null;

  const headlineReason = useMemo(() => {
    if (!execution) return 'Record or import a trade to inspect plan adherence.';
    if (!matchedPlan) {
      return activeRecord?.match.status === 'ambiguous'
        ? 'Multiple plans could match this trade. Link the right plan under More.'
        : 'Unplanned trade — no matching plan was committed before entry.';
    }
    const failedNames = checks.filter((c) => c.status === 'fail').map((c) => c.name);
    const unknownNames = checks.filter((c) => c.status === 'unknown').map((c) => c.name);
    if (failedNames.length) {
      const first = failedNames[0];
      if (first === 'Entry' && entryDeltaPct != null) {
        return `Entry ${entryDeltaPct > 0 ? 'above' : 'below'} your planned range (${fmt(execution.entry)} vs plan ${fmt(matchedPlan.entry)}).`;
      }
      if (first === 'Size') return `Position size (${fmt(execution.size, 2)}) differed from plan (${fmt(matchedPlan.size, 2)}).`;
      if (first === 'Leverage') return `Leverage (${execution.leverage}×) exceeded plan (${matchedPlan.leverage}×).`;
      return `Deviated on ${failedNames.join(', ')}${typeof execution.pnl === 'number' && execution.pnl > 0 ? ' (profitable outcome, still requires review)' : ''}.`;
    }
    if (unknownNames.length) {
      return `${unknownNames.join(', ')} unverified (e.g., manual close without stop/target proof).`;
    }
    if (typeof execution.pnl === 'number' && execution.pnl < 0) {
      return `Disciplined loss · Followed all plan rules despite −$${Math.abs(execution.pnl).toFixed(2)} P&L.`;
    }
    return 'Followed entry, size, leverage, and planned exit.';
  }, [execution, matchedPlan, activeRecord?.match.status, checks, entryDeltaPct]);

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
    },
    {
      name: 'Size',
      color: '#d4d4d8',
      value: execution ? fmt(execution.size, 2) : '—',
      sub: matchedPlan
        ? `Plan ${fmt(matchedPlan.size, 2)} · ${
            execution && Math.abs(execution.size - matchedPlan.size) < 0.001 ? 'exact' : checkByName('Size')?.status ?? 'checked'
          }`
        : 'Plan position size',
      passed: checkByName('Size')?.status === 'pass',
    },
    {
      name: 'Leverage',
      color: '#a1a1aa',
      value: execution?.leverage != null ? `${execution.leverage}×` : '—',
      sub: matchedPlan
        ? `Plan ${matchedPlan.leverage}× · ${checkByName('Leverage')?.status === 'pass' ? 'on plan' : checkByName('Leverage')?.status ?? 'checked'}`
        : 'Plan leverage cap',
      passed: checkByName('Leverage')?.status === 'pass',
    },
    {
      name: 'Exit',
      color: '#71717a',
      value: execution?.exit != null ? fmt(execution.exit) : '—',
      sub: (() => {
        const c = checkByName('Exit');
        if (execution?.exit == null) return 'No exit recorded';
        if (!c || !matchedPlan) return 'Unverified exit';
        if (execution.exitEvidence === 'unknown' || c?.status === 'unknown') {
          return matchedPlan ? `Exit unverified. Plan stop ${fmt(matchedPlan.stop)}.` : 'Exit reason unverified';
        }
        return matchedPlan
          ? `Plan ${execution.exitEvidence === 'target' ? 'target' : 'stop'} ${fmt(
              execution.exitEvidence === 'target' ? matchedPlan.target : matchedPlan.stop
            )} · ${c?.status ?? 'verified'}`
          : 'Verified exit';
      })(),
      passed: checkByName('Exit')?.status === 'pass',
    },
  ];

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
    () => allReports.filter((r) => r.result?.checks.some((c) => c.name === selectedAxis && c.status !== 'unknown')),
    [allReports, selectedAxis]
  );

  return (
    <div className="cx-page">
      {/* Unified Header Row · 5-Second Readability */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="cx-k">Mirror · Behavioral verdict</div>
          <h1 className="text-2xl sm:text-4xl font-bold tracking-tight">
            {!execution
              ? 'No trades recorded yet'
              : checks.length
                ? `${passed} of ${totalChecks} checks passed`
                : activeRecord?.match.status === 'ambiguous' ? 'Plan match needs review' : 'Unplanned trade'}
          </h1>
          <p className="text-xs text-[var(--cx-subtle)] max-w-2xl">
            {headlineReason}
            {activeGap && (
              <span className="cx-m text-[var(--cx-muted)]">
                {' '}
                · Discipline Gap {activeGap.gap >= 0 ? '+' : '−'}${Math.abs(activeGap.gap).toFixed(2)} (counterfactual)
              </span>
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
          {execution && onInspectReplay && (
            <button
              type="button"
              onClick={() => onInspectReplay(execution.id)}
              className="cx-pill cx-pill-btn on !py-1.5 !px-3.5 text-xs"
            >
              Inspect in Replay ↗
            </button>
          )}
          <select
            aria-label="Filter execution source"
            value={sourceFilter}
            onChange={(e) => {
              setSourceFilter(e.target.value);
              setActiveId('');
            }}
            className="cx-select !w-auto max-w-full text-xs"
          >
            <option value="all">All sources</option>
            <option value="simulation">Paper simulation</option>
            <option value="solana">Solana</option>
            <option value="metatrader">MetaTrader</option>
          </select>
        </div>
      </div>

      {/* Symmetric 3-Column Bento Grid: Left Cards | Center Discipline Ring | Right Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,270px)_minmax(0,1fr)_minmax(0,270px)] gap-5 items-center">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
          {checkCards.slice(0, 2).map((card) => (
            <button
              key={card.name}
              type="button"
              onClick={() => setSelectedAxis(card.name)}
              className="cx-g text-left cursor-pointer transition-colors"
              style={{
                borderColor: selectedAxis === card.name ? 'rgba(255,255,255,0.36)' : undefined,
              }}
            >
              <div className="cx-k" style={{ color: card.color }}>
                {card.name}
              </div>
              <div className="cx-m text-xl my-1.5 text-[var(--cx-text)]">{card.value}</div>
              <div className="text-[13px] text-[var(--cx-muted)] leading-snug">{card.sub}</div>
            </button>
          ))}
        </div>

        <div className="order-first lg:order-none relative flex items-center justify-center py-2">
          <svg
            width="320"
            height="320"
            viewBox="0 0 380 380"
            role="img"
            aria-label={`Four checks, ${passed} passed`}
            className="max-w-full h-auto"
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
                style={{ cursor: 'pointer', opacity: selectedAxis === card.name ? 1 : 0.85 }}
                onClick={() => setSelectedAxis(card.name)}
              />
            ))}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <div className="cx-t text-[76px] sm:text-[84px] font-bold tracking-[-0.04em] leading-none">
              {displayScore}
            </div>
            <div className="cx-k mt-2">{statusText}</div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
          {checkCards.slice(2, 4).map((card) => (
            <button
              key={card.name}
              type="button"
              onClick={() => setSelectedAxis(card.name)}
              className="cx-g text-left cursor-pointer transition-colors"
              style={{
                borderColor: selectedAxis === card.name ? 'rgba(255,255,255,0.36)' : undefined,
              }}
            >
              <div className="cx-k" style={{ color: card.color }}>
                {card.name}
              </div>
              <div className="cx-m text-xl my-1.5 text-[var(--cx-text)]">{card.value}</div>
              <div className="text-[13px] text-[var(--cx-muted)] leading-snug">{card.sub}</div>
            </button>
          ))}
        </div>
      </div>

      {/* More: Evidence, Tolerance, Discipline Gap & Audit Journal */}
      <details className="cx-details">
        <summary>
          <span>More · Scoring and evidence</span>
          <span className="cx-k">{evidenceForAxis.length} records evaluated</span>
        </summary>
        <div className="space-y-4">
          <div className="text-xs">
            <strong>Overall adherence {overall.score === null ? '—' : `${overall.score}/100`}</strong>
            <p className="text-[var(--cx-muted)]">{overall.assessed} assessed · {overall.unplanned} unplanned · {overall.unresolved} unresolved</p>
            <p className="text-[var(--cx-muted)]">Checks are equally weighted. Unplanned trades and recorded violations score zero. Unresolved records are excluded.</p>
          {onOpenLantern && (
            <button
              type="button"
              onClick={onOpenLantern}
              className="cx-pill cx-pill-btn !py-1.5 !px-3.5 text-xs"
            >
              Open Lantern
            </button>
          )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="cx-k">Evidence for {selectedAxis}</div>
              <div className="text-xs text-[var(--cx-muted)] mt-0.5">
                {evidenceForAxis.length} records evaluated · Entry tolerance {tol}% ·{' '}
                {intel.gapCount > 0
                  ? `Aggregate Discipline Gap: ${intel.gap >= 0 ? '+' : '−'}$${Math.abs(intel.gap).toFixed(2)} over ${intel.gapCount} eligible trades (counterfactual before slippage/funding)`
                  : 'Discipline Gap requires simulated trades with verified stop/target exits'}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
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
              <span className="text-[var(--cx-muted)]">Entry tolerance (%)</span>
              <input
                type="number"
                min="0"
                max="5"
                step="0.05"
                value={tol}
                onChange={(e) => setTol(Number(e.target.value))}
                className="cx-input cx-m !w-20 !py-1"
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
                className="cx-pill cx-pill-btn !py-1 !px-3"
              >
                Update
              </button>
              {tolMsg && <span className="cx-m text-[11px] text-[var(--cx-muted)]">{tolMsg}</span>}
            </div>
          </div>

          {showCompare && prevScores && (
            <div className="grid grid-cols-2 sm:grid-cols-4 border-y border-[var(--cx-line)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--cx-line)] text-xs">
              {intel.dimensions.map((d) => (
                <div key={d.name} className="p-3">
                  <div className="cx-k">{d.name}</div>
                  <div className="cx-m text-base font-medium mt-1">{d.score ?? '—'}%</div>
                  <div className="text-[11px] text-[var(--cx-muted)] mt-0.5">
                    Earlier: {prevScores[d.name as keyof typeof prevScores] ?? '—'}%
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 border-y border-[var(--cx-line)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--cx-line)] text-xs cx-m">
            <div className="p-3 flex items-center justify-between gap-2">
              <span className="text-[var(--cx-muted)] font-sans">Unmatched</span>
              <span className="font-semibold">{pat.unmatched}</span>
            </div>
            <div className="p-3 flex items-center justify-between gap-2">
              <span className="text-[var(--cx-muted)] font-sans">Ambiguous</span>
              <span className="font-semibold">{pat.ambiguous}</span>
            </div>
            <div className="p-3 flex items-center justify-between gap-2">
              <span className="text-[var(--cx-muted)] font-sans">Leverage Over Plan</span>
              <span className="font-semibold">{pat.leverage}</span>
            </div>
            <div className="p-3 flex items-center justify-between gap-2">
              <span className="text-[var(--cx-muted)] font-sans">Re-entry &lt;15m</span>
              <span className="font-semibold">
                {pat.rapid} / {pat.lossOpportunities}
              </span>
            </div>
          </div>
          {pat.comparableAfterLoss > 0 && <p className="text-xs text-[var(--cx-muted)]">Larger same-market entries after a recorded loss: {pat.largerAfterLoss} / {pat.comparableAfterLoss} comparable entries. This is an observed size change, not evidence of motive.</p>}
        </div>
      </details>

      <ExecutionJournalPanel
        w={w}
        rows={filteredJournal}
        activeRecord={activeRecord}
        sourceFilter={sourceFilter}
        onSourceFilter={(s) => {
          setSourceFilter(s);
          setActiveId('');
        }}
        onSelectId={(id) => {
          setActiveId(id);
          onSelectExecution(id);
        }}
        onEditMatch={onEditMatch}
        onGoConnections={onGoConnections}
      />
    </div>
  );
}

export function ReplayPage({
  w,
  paper,
  initialExecution,
  onSelectExecution,
  onReview,
  onEditMatch,
  onGoConnections,
}: {
  w: Workspace;
  paper: Paper;
  initialExecution?: string;
  onSelectExecution: (id: string) => void;
  onReview: (id: string) => void;
  onEditMatch: (id: string, next: string | null, reason: string, expected: number) => Promise<void>;
  onGoConnections: () => void;
}) {
  const allReports = reports(w);
  const [sourceFilter, setSourceFilter] = useState('all');
  const [activeId, setActiveId] = useState(initialExecution ?? '');
  const [cursor, setCursor] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState(850);
  const [candleDriven, setCandleDriven] = useState(false);

  useEffect(() => {
    if (initialExecution) setActiveId(initialExecution);
  }, [initialExecution]);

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

  const totalSteps = events.length;
  const clampedCursor = Math.max(0, Math.min(cursor, totalSteps - 1));

  useEffect(() => {
    setCursor(0);
    setPlaying(false);
    setCandleDriven(false);
  }, [execution?.id, totalSteps]);

  useEffect(() => {
    if (!playing || candleDriven) return;
    if (clampedCursor >= totalSteps - 1) {
      setPlaying(false);
      return;
    }
    const id = window.setTimeout(() => setCursor((c) => Math.min(totalSteps - 1, c + 1)), speedMs);
    return () => window.clearTimeout(id);
  }, [playing, candleDriven, clampedCursor, totalSteps, speedMs]);

  const handleStopPlay = useCallback(() => setPlaying(false), []);
  const handleCandlesReady = useCallback((ready: boolean) => setCandleDriven(ready), []);

  const currentEvent = events[clampedCursor];
  const entryDeltaPct = execution && matchedPlan && matchedPlan.entry > 0
    ? (execution.entry - matchedPlan.entry) * 100 / matchedPlan.entry : null;

  const d = execution ? replayDetails(matchedPlan, execution) : null;
  const risk = execution ? riskCheck(execution, matchedPlan) : null;
  const gap = execution && matchedPlan ? disciplineGap(matchedPlan, execution) : null;

  return (
    <div className="cx-page">
      {/* Header Row · 5-Second Readability */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="cx-k">
            Replay{totalSteps > 0 ? ` · ${currentEvent?.label ?? 'Step'} (${clampedCursor + 1}/${totalSteps})` : ''}
          </div>
          <h1 className="text-2xl sm:text-4xl font-bold tracking-tight">
            {!execution
              ? 'No trades recorded yet'
              : matchedPlan
                ? `Planned entry $${fmt(matchedPlan.entry)} → Recorded entry $${fmt(execution.entry)}`
                : `${execution.market} · Recorded entry $${fmt(execution.entry)}`}
          </h1>
          {execution && (
            <p className="text-xs text-[var(--cx-subtle)] max-w-2xl">
              {(() => {
                const startMs = Date.parse(execution.openedAt);
                const endMs = execution.closedAt ? Date.parse(execution.closedAt) : NaN;
                const durSec = Number.isFinite(startMs) && Number.isFinite(endMs) && endMs >= startMs
                  ? Math.round((endMs - startMs) / 1000)
                  : null;
                const durLabel = durSec === null
                  ? 'Open'
                  : durSec < 60
                    ? `${durSec}s duration`
                    : `${Math.floor(durSec / 60)}m ${durSec % 60}s duration`;
                if (matchedPlan) {
                  return `Window −5s → close (${durLabel}) · Entry ${entryDeltaPct != null ? `${entryDeltaPct >= 0 ? '+' : ''}${entryDeltaPct.toFixed(2)}% vs plan` : 'checked'} · Leverage ${execution.leverage ?? '—'}× (plan ${matchedPlan.leverage}×)`;
                }
                return `Window −5s → close (${durLabel}) · ${execution.exit != null ? `Exit $${fmt(execution.exit)}` : 'Open position'}`;
              })()}
            </p>
          )}
          {execution && (() => { const signal=entrySignal(w.executions,execution); const text=signal ? signalText(signal) : []; return text.length ? <p className="text-xs text-[var(--cx-muted)]">{text.join(' · ')}</p> : null; })()}
        </div>

        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-xs">
          {execution && (
            <button type="button" className="cx-pill cx-pill-btn" onClick={() => onReview(execution.id)}>
              Review in Mirror
            </button>
          )}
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
              onChange={(e) => {
                setActiveId(e.target.value);
                onSelectExecution(e.target.value);
              }}
              className="cx-select cx-m !w-auto max-w-[260px]"
            >
              {filtered.map(({ execution: e, match: m }) => (
                <option key={e.id} value={e.id}>
                  {e.market} · {e.side.toUpperCase()} · {new Date(e.openedAt).toLocaleDateString()} ({m.status})
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Main Chart + Docked Telemetry + Unified Transport Controls */}
      <section className="cx-g !p-0 overflow-hidden">
        {execution ? (
          <ReplayChart
            execution={execution}
            plan={matchedPlan}
            events={events}
            cursor={Math.min(clampedCursor, Math.max(0, events.length - 1))}
            playing={playing}
            speedMs={speedMs}
            onSyncCursor={setCursor}
            onStopPlay={handleStopPlay}
            onCandlesReady={handleCandlesReady}
            onSelect={(idx) => {
              setPlaying(false);
              setCursor(Math.min(totalSteps - 1, idx));
            }}
          />
        ) : (
          <p className="p-6 text-sm text-[var(--cx-muted)]">No trades recorded yet for this source.</p>
        )}

        {/* Unified Playback & Timeline Strip */}
        {execution && totalSteps > 0 && (
          <div className="border-t border-[var(--cx-line)] px-4 sm:px-5 py-3 flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  className="cx-btn !py-1.5 !px-4 text-xs"
                  disabled={totalSteps < 2 && !candleDriven}
                  aria-label={playing ? 'Pause replay' : 'Play replay'}
                  onClick={() => {
                    if (clampedCursor >= totalSteps - 1) setCursor(0);
                    setPlaying((p) => !p);
                  }}
                >
                  {playing ? <Pause size={13} /> : <Play size={13} />}
                  {playing ? 'Pause' : 'Play'}
                </button>
                <button
                  type="button"
                  aria-label="Previous step"
                  disabled={clampedCursor <= 0}
                  onClick={() => {
                    setPlaying(false);
                    setCursor((c) => Math.max(0, c - 1));
                  }}
                  className="cx-pill cx-pill-btn !px-2 !py-1.5 disabled:opacity-35"
                >
                  <ChevronLeft size={14} />
                </button>
                <button
                  type="button"
                  aria-label="Next step"
                  disabled={clampedCursor >= totalSteps - 1}
                  onClick={() => {
                    setPlaying(false);
                    setCursor((c) => Math.min(totalSteps - 1, c + 1));
                  }}
                  className="cx-pill cx-pill-btn !px-2 !py-1.5 disabled:opacity-35"
                >
                  <ChevronRight size={14} />
                </button>
              </div>

              <div className="flex-1 min-w-[160px] flex items-center gap-3">
                <input
                  className="w-full min-w-0 accent-current cursor-pointer"
                  type="range"
                  aria-label="Replay timeline"
                  min={0}
                  max={Math.max(0, totalSteps - 1)}
                  value={clampedCursor}
                  disabled={totalSteps < 2}
                  aria-valuetext={currentEvent?.label}
                  onChange={(e) => {
                    setPlaying(false);
                    setCursor(Number(e.target.value));
                  }}
                />
              </div>

              <div className="flex items-center gap-1 cx-m text-[11px] shrink-0">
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
            </div>

            {events.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                {events.map((ev, idx) => (
                  <button
                    key={`${ev.at}-${idx}`}
                    type="button"
                    onClick={() => {
                      setPlaying(false);
                      setCursor(idx);
                    }}
                    aria-pressed={idx === clampedCursor}
                    className={`cx-pill cx-pill-btn !py-1 !px-2.5 ${idx === clampedCursor ? 'on' : ''}`}
                  >
                    {idx + 1}. {ev.label}
                    {typeof ev.price === 'number' ? ` · $${fmt(ev.price)}` : ''}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Clean Docked Execution Readout Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 border-t border-[var(--cx-line)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--cx-line)] text-xs">
          <div className="px-4 py-3">
            <div className="cx-k">Entry</div>
            <div className="cx-m text-sm mt-1">
              {fmt(execution?.entry)}{entryDeltaPct != null && ` · ${entryDeltaPct >= 0 ? '+' : ''}${entryDeltaPct.toFixed(2)}%`}
            </div>
          </div>
          <div className="px-4 py-3">
            <div className="cx-k">Exit</div>
            <div className="cx-m text-sm mt-1">
              {fmt(execution?.exit)}{execution?.exit != null && execution.exitEvidence && ` · ${execution.exitEvidence}`}
            </div>
          </div>
          <div className="px-4 py-3">
            <div className="cx-k">Discipline Gap</div>
            <div className="cx-m text-sm mt-1">
              {gap ? `${gap.gap >= 0 ? '+' : '−'}$${Math.abs(gap.gap).toFixed(2)}` : 'Unmatched'}
            </div>
          </div>
          <div className="px-4 py-3">
            <div className="cx-k">Risk Check</div>
            <div className="cx-m text-sm mt-1 uppercase">{risk?.status ?? 'unknown'}</div>
          </div>
        </div>
      </section>

      {/* Historical Candles & Gap Audit */}
      {execution && (
        <details className="cx-details" open={execution.source !== 'simulation'}>
          <summary>
            <span>Execution metrics and gap audit</span>
            <span className="cx-k">
              {execution.market} · {risk?.status ?? 'checked'}
            </span>
          </summary>
          <div className="space-y-4">
            {d && (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 border-y border-[var(--cx-line)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--cx-line)] text-xs cx-m">
                <div className="p-3">
                  <div className="cx-k">Planned Entry</div>
                  <div className="mt-1">{fmt(d.plannedEntry)}</div>
                </div>
                <div className="p-3">
                  <div className="cx-k">Actual Entry</div>
                  <div className="mt-1">{fmt(d.actualEntry)}</div>
                </div>
                <div className="p-3">
                  <div className="cx-k">Planned Stop / Target</div>
                  <div className="mt-1">
                    {matchedPlan ? `${fmt(matchedPlan.stop)} / ${fmt(matchedPlan.target)}` : '—'}
                  </div>
                </div>
                <div className="p-3">
                  <div className="cx-k">Recorded Exit</div>
                  <div className="mt-1">{fmt(execution.exit)}</div>
                </div>
                <div className="p-3">
                  <div className="cx-k">Planned Size</div>
                  <div className="mt-1">{fmt(d.plannedSize, 2)}</div>
                </div>
                <div className="p-3">
                  <div className="cx-k">Actual Size</div>
                  <div className="mt-1">{fmt(d.actualSize, 2)}</div>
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
        onSelectId={(id) => {
          setActiveId(id);
          onSelectExecution(id);
        }}
        onEditMatch={onEditMatch}
        onGoConnections={onGoConnections}
      />
    </div>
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
          className="cx-select !w-auto max-w-full text-xs"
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
        <div className="grid grid-cols-1 lg:grid-cols-12 border-t border-[var(--cx-line)] divide-y lg:divide-y-0 lg:divide-x divide-[var(--cx-line)]">
          <div className="lg:col-span-5 divide-y divide-[var(--cx-line)] max-h-72 overflow-y-auto">
            {rows.map(({ execution: rowE, match: rowM }) => (
              <button
                key={rowE.id}
                type="button"
                onClick={() => onSelectId(rowE.id)}
                className={`w-full text-left px-3 py-2.5 text-xs cursor-pointer transition-colors ${
                  e?.id === rowE.id ? 'bg-[var(--cx-soft)] font-semibold' : 'hover:bg-[var(--cx-soft)]'
                }`}
              >
                <div className="flex justify-between">
                  <span>
                    {rowE.market} · <span className="uppercase">{rowE.side}</span>
                  </span>
                  <span className="cx-m text-[11px] text-[var(--cx-muted)]">{rowM.status}</span>
                </div>
                <div className="cx-m text-[11px] text-[var(--cx-muted)] mt-0.5">
                  {rowE.source} · {new Date(rowE.openedAt).toLocaleString()}
                </div>
              </button>
            ))}
          </div>

          {e && (
            <div className="lg:col-span-7 p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between border-b border-[var(--cx-line)] pb-2">
                <strong className="text-sm">
                  {e.market} · {activeRecord?.result?.verdict.replaceAll('_', ' ') || m?.status}
                </strong>
                <span className="cx-m text-[var(--cx-muted)]">{e.source}</span>
              </div>

              {activeRecord?.result && (
                <div className="grid grid-cols-2 sm:grid-cols-4 border-y border-[var(--cx-line)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--cx-line)] cx-m text-[11px]">
                  {activeRecord.result.checks.map((c) => (
                    <div key={c.name} className="p-2.5">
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
