import React, { useEffect, useMemo, useState } from 'react';
import { Play, Pause, SkipBack, SkipForward, GitCompare } from 'lucide-react';
import type { Workspace } from '../workspace';
import type { Execution, Plan } from '../engine';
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
import { replayEvents, planLevels } from '../visual-model';
import { ReplayChart } from './ReplayChart';
import './concept.css';

const fmt = (n: number | null | undefined, dp = 4) =>
  n === null || n === undefined || !Number.isFinite(n) ? 'Unknown' : String(Number(n.toFixed(dp)));


const CHECK_TONE: Record<string, string> = { pass: '#fafafa', fail: '#71717a', unknown: 'rgba(161,161,170,.35)' };

function pctDiff(actual: number, plan: number) {
  if (!Number.isFinite(actual) || !Number.isFinite(plan) || plan === 0) return null;
  return ((actual - plan) / plan) * 100;
}

/** Concept "Mirror · You vs. You": a ring of the four plan checks for the latest reviewed trade. */
function MirrorHero({ w, rows, fallbackScore }: {
  w: Workspace;
  rows: ReturnType<typeof reports>;
  fallbackScore: number | null;
}) {
  const latest = [...rows]
    .sort((a, b) => Date.parse(a.execution.closedAt || a.execution.openedAt) - Date.parse(b.execution.closedAt || b.execution.openedAt))
    .pop();
  const checks = latest?.result?.checks ?? [];
  const known = checks.filter((c) => c.status !== 'unknown');
  const passed = known.filter((c) => c.status === 'pass').length;
  const e = latest?.execution;
  const plan = latest && latest.match.status === 'matched' ? w.plans.find((p) => p.id === latest.match.candidates[0]) : undefined;
  const score = latest?.result?.score ?? fallbackScore;
  const complete = latest?.result?.coverage === 1;

  const R = 150;
  const C = 2 * Math.PI * R;
  const gap = 12;
  const segs = checks.length || 4;
  const segLen = C / segs - gap;

  const detail = (name: string): { value: string; sub: string } => {
    const status = checks.find((c) => c.name === name)?.status ?? 'unknown';
    if (!e) return { value: '—', sub: 'No reviewed trade yet' };
    const f = (n: number | undefined, dp = 2) => (n === undefined || !Number.isFinite(n) ? 'Unknown' : String(Number(n.toFixed(dp))));
    if (name === 'Entry') {
      const d = plan ? pctDiff(e.entry, plan.entry) : null;
      return { value: f(e.entry), sub: plan ? `Plan ${f(plan.entry)}${d === null ? '' : ` · ${d >= 0 ? '+' : ''}${d.toFixed(2)}%`}` : 'No matched plan' };
    }
    if (name === 'Size') return { value: f(e.size), sub: plan ? `Plan ${f(plan.size)} · ${status === 'pass' ? 'exact' : status}` : 'No matched plan' };
    if (name === 'Leverage') return { value: e.leverage === undefined ? 'Unknown' : `${f(e.leverage, 1)}×`, sub: plan ? `Plan ${f(plan.leverage, 1)}× · ${status === 'pass' ? 'on plan' : status}` : 'No matched plan' };
    const exitNote = e.exitEvidence === 'manual' ? 'Manual close' : e.exitEvidence === 'stop' ? 'Stop hit' : e.exitEvidence === 'target' ? 'Target hit' : 'Unverified';
    return { value: e.exit === undefined ? 'Open' : f(e.exit), sub: `${exitNote}${plan ? ` · plan stop ${f(plan.stop)}` : ''}` };
  };

  const card = (name: string) => {
    const d = detail(name);
    const status = checks.find((c) => c.name === name)?.status ?? 'unknown';
    return (
      <div className="cx-glass" key={name}>
        <div className="cx-eyebrow" style={{ color: status === 'pass' ? 'var(--fg)' : undefined }}>{name}</div>
        <div className="cx-mono">{d.value}</div>
        <small>{d.sub}</small>
      </div>
    );
  };

  return (
    <section className="cx-mirror-hero" aria-label="Latest trade against plan">
      <div className="cx-mirror-left">
        <div>
          <div className="cx-eyebrow">Mirror · You vs. You</div>
          <h1 className="cx-mirror-title">
            {latest && known.length
              ? `You followed ${passed} of ${known.length} commitments`
              : 'No reviewed trade to compare yet'}
          </h1>
        </div>
        {card('Entry')}
        {card('Size')}
      </div>
      <div className="cx-ring">
        <svg viewBox="0 0 380 380" role="img" aria-label={latest ? `${passed} of ${known.length} checks passed` : 'No checks yet'}>
          <circle cx="190" cy="190" r={R} fill="none" stroke="rgba(255,255,255,.08)" strokeWidth="16" />
          <g className="cx-pulse">
            {Array.from({ length: segs }).map((_, i) => (
              <circle
                key={i} cx="190" cy="190" r={R} fill="none" strokeWidth="16" strokeLinecap="round"
                stroke={CHECK_TONE[checks[i]?.status ?? 'unknown']}
                strokeDasharray={`${Math.max(segLen, 1)} ${C}`}
                strokeDashoffset={-(i * (C / segs))}
                transform="rotate(-90 190 190)"
              />
            ))}
          </g>
        </svg>
        <div className="cx-ring-center">
          <div className="cx-ring-score cx-grad-text">{score === null ? '—' : Math.round(score)}</div>
          <div className="cx-eyebrow">{latest ? `${complete ? 'Complete' : 'Provisional'} · ${passed} of ${known.length}` : 'Awaiting evidence'}</div>
        </div>
      </div>
      <div className="cx-mirror-cards">
        {card('Leverage')}
        {card('Exit')}
      </div>
    </section>
  );
}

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
  const stats = summary(w);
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

  // Compute prior-window comparison strictly from recorded reports when >= 4 eligible trades exist
  const prevScores = useMemo(() => {
    const half = Math.floor(allReports.length / 2);
    if (half < 2) return null;
    const prevRows = allReports.slice(0, half).filter((r) => r.result);
    const avg = (name: string) => {
      const checks = prevRows
        .map((r) => r.result?.checks.find((c) => c.name === name))
        .filter((c) => c && c.status !== 'unknown');
      if (!checks.length) return null;
      return Math.round((checks.filter((c) => c?.status === 'pass').length / checks.length) * 100);
    };
    return {
      Entry: avg('Entry'),
      Size: avg('Size'),
      Leverage: avg('Leverage'),
      Exit: avg('Exit'),
    };
  }, [allReports]);

  const axes = useMemo(() => {
    const completeRows = allReports.filter((r) => r.result?.coverage === 1);
    const adherenceScore =
      completeRows.length > 0
        ? Math.round(
            (completeRows.filter((r) => r.result?.verdict === 'adherent').length / completeRows.length) * 100
          )
        : null;
    const consistencyScore =
      allReports.length > 0
        ? Math.round((completeRows.length / allReports.length) * 100)
        : null;

    return [
      ...intel.dimensions.map((d) => ({
        key: d.name,
        label: d.name === 'Entry' ? 'Entry Discipline' : d.name === 'Size' ? 'Position Sizing' : d.name === 'Leverage' ? 'Leverage Discipline' : 'Exit Discipline',
        score: d.score,
        previousScore: prevScores ? prevScores[d.name as keyof typeof prevScores] ?? null : null,
        count: d.count,
      })),
      {
        key: 'Adherence',
        label: 'Plan Adherence',
        score: adherenceScore,
        previousScore: null,
        count: completeRows.length,
      },
      {
        key: 'Consistency',
        label: 'Evidence Coverage',
        score: consistencyScore,
        previousScore: null,
        count: allReports.length,
      },
    ];
  }, [intel.dimensions, allReports, prevScores]);

  const evidenceForAxis = useMemo(() => {
    return allReports.filter((r) => {
      if (selectedAxis === 'Adherence' || selectedAxis === 'Consistency') return true;
      return r.result?.checks.some((c) => c.name === selectedAxis && c.status !== 'unknown');
    });
  }, [allReports, selectedAxis]);

  const filteredJournal = allReports.filter((r) => sourceFilter === 'all' || r.execution.source === sourceFilter);
  const activeRecord = filteredJournal.find((r) => r.execution.id === activeId) ?? filteredJournal[0] ?? null;

  return (
    <div className="ledger-detail-page space-y-6">
      <MirrorHero w={w} rows={allReports} fallbackScore={stats.score} />

      <dl className="ledger-stat-rack" aria-label="Discipline overview">
        {[
          ['Discipline Score', stats.score === null ? '—' : `${stats.score} / 100`],
          ['Adherent Trades', String(stats.adherent)],
          ['Complete Evidence', `${Math.round(stats.coverage * 100)}%`],
          ['Discipline Gap', intel.gapCount ? `$${intel.gap.toFixed(2)}` : '—'],
        ].map(([k, v]) => (
          <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
        ))}
      </dl>

      <div className="ledger-detail-split ledger-mirror-split ledger-activity-surface">
        <section className="ledger-detail-panel space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
            <div>
              <h2 className="text-sm font-semibold">Discipline by dimension</h2>
              <p className="text-[11px] text-[var(--muted)]">
                Select a score to see the records behind it.
              </p>
            </div>
            <button
              type="button"
              disabled={!prevScores}
              onClick={() => setShowCompare((c) => !c)}
              aria-pressed={showCompare}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] border cursor-pointer disabled:opacity-40 ${
                showCompare ? 'border-[var(--fg)] bg-[var(--bg-muted)]' : 'border-[var(--border)] text-[var(--muted)]'
              }`}
              title={prevScores ? 'Show the earlier execution window' : 'Requires at least 4 reviewed executions to compare'}
            >
              <GitCompare className="w-3.5 h-3.5" />
              Compare prior
            </button>
          </div>

          <div className="space-y-2" role="group" aria-label="Discipline scores">
            {axes.map((axis) => (
              <button
                key={axis.key}
                type="button"
                aria-pressed={selectedAxis === axis.key}
                onClick={() => setSelectedAxis(axis.key)}
                className="ledger-diagram-row"
              >
                <span className="flex flex-wrap justify-between gap-x-3">
                  <span className="font-medium">{axis.label}</span>
                  <span className="tabular-nums">{axis.score === null ? 'No score' : `${axis.score}%`}</span>
                </span>
                {axis.score !== null && (
                  <span className="ledger-diagram-track" aria-hidden="true">
                    <span style={{ width: `${axis.score}%` }} />
                  </span>
                )}
                {showCompare && axis.previousScore !== null && (
                  <>
                    <span className="block text-[11px] text-[var(--muted)]">Earlier {axis.previousScore}%</span>
                    <span className="ledger-diagram-track ledger-diagram-earlier" aria-hidden="true">
                      <span style={{ width: `${axis.previousScore}%` }} />
                    </span>
                  </>
                )}
                <span className="block text-[11px] text-[var(--muted)]">{axis.count} observations</span>
              </button>
            ))}
          </div>
        </section>

        <section className="ledger-detail-panel space-y-5">
          <div>
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
              <div>
                <h2 className="text-sm font-semibold">
                  Evidence for {axes.find((a) => a.key === selectedAxis)?.label ?? selectedAxis}
                </h2>
                <p className="text-[11px] text-[var(--muted)]">
                  Most recent records for this dimension
                </p>
              </div>
              <span className="font-mono text-xs" aria-live="polite">{evidenceForAxis.length} records</span>
            </div>

            {evidenceForAxis.length ? (
              <div key={selectedAxis} className="divide-y divide-[var(--border)] mt-2 max-h-72 overflow-y-auto ledger-reveal">
                {evidenceForAxis.slice(-8).reverse().map(({ execution: e, result: r }) => {
                  const chk = r?.checks.find((c) => c.name === selectedAxis);
                  return (
                    <div key={e.id} className="py-2.5 flex items-center justify-between text-xs">
                      <div>
                        <div className="font-semibold">
                          {e.market} · <span className="uppercase">{e.side}</span>
                        </div>
                        <div className="font-mono text-[11px] text-[var(--muted)]">
                          {e.source} · {new Date(e.openedAt).toLocaleDateString()}
                        </div>
                      </div>
                      <span
                        className={`font-mono font-semibold uppercase ${
                          chk?.status === 'fail' || r?.verdict === 'deviation'
                            ? 'text-[var(--fin-down)]'
                            : chk?.status === 'pass' || r?.verdict === 'adherent'
                              ? 'text-[var(--fin-up)]'
                              : 'text-[var(--muted)]'
                        }`}
                      >
                        {chk?.status ?? r?.verdict ?? 'unknown'}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-[var(--muted)] py-5">
                No matched execution evidence recorded for this dimension yet.
              </p>
            )}
          </div>

          <details className="ledger-more text-xs">
            <summary>Behavior patterns</summary>
            <p className="text-[11px] text-[var(--muted)]">
              Describes recorded executions only—not psychological diagnoses or inferred motives.
            </p>
            <div className="grid grid-cols-2 gap-2 font-mono text-[11px]">
              <div className="border border-[var(--border)] bg-[var(--bg)] p-2.5 flex justify-between">
                <span className="font-sans text-[var(--muted)]">Unmatched</span>
                <span>{pat.unmatched}</span>
              </div>
              <div className="border border-[var(--border)] bg-[var(--bg)] p-2.5 flex justify-between">
                <span className="font-sans text-[var(--muted)]">Ambiguous</span>
                <span>{pat.ambiguous}</span>
              </div>
              <div className="border border-[var(--border)] bg-[var(--bg)] p-2.5 flex justify-between">
                <span className="font-sans text-[var(--muted)]">Leverage Over Plan</span>
                <span>{pat.leverage}</span>
              </div>
              <div className="border border-[var(--border)] bg-[var(--bg)] p-2.5 flex justify-between">
                <span className="font-sans text-[var(--muted)]">Re-entry &lt;15m</span>
                <span>
                  {pat.rapid} / {pat.lossOpportunities}
                </span>
              </div>
            </div>
          </details>

          {/* Entry Tolerance Control */}
          <div className="border-t border-[var(--border)] pt-4 flex flex-wrap items-end justify-between gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-[11px] text-[var(--muted)]">Entry Price Tolerance (%)</span>
              <input
                type="number"
                min="0"
                max="10"
                step="0.05"
                value={tol}
                onChange={(e) => setTol(Number(e.target.value))}
                className="block w-32 border border-[var(--border-strong)] bg-[var(--bg)] px-2.5 py-1.5 font-mono"
              />
            </label>
            <button
              type="button"
              onClick={async () => {
                setTolMsg('');
                try {
                  decodeReviewSettings({ tolerancePct: tol });
                  await onSaveTolerance(tol, currentTol);
                  setTolMsg('Tolerance saved.');
                } catch (err) {
                  setTolMsg(err instanceof Error ? err.message : String(err));
                }
              }}
              className="px-4 py-2 border border-[var(--border-strong)] hover:border-[var(--fg)] cursor-pointer"
            >
              Update tolerance
            </button>
            {tolMsg && <span className="font-mono text-[11px] text-[var(--muted)]">{tolMsg}</span>}
          </div>
        </section>
      </div>

      {/* Execution Journal & Audited Plan Match Correction */}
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
  const [cursor, setCursor] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState(850);

  const filtered = allReports.filter((r) => sourceFilter === 'all' || r.execution.source === sourceFilter);
  const active = filtered.find((r) => r.execution.id === activeId) ?? filtered[0] ?? null;

  const execution = active?.execution;
  const matchedPlan =
    active?.match.status === 'matched' ? w.plans.find((x) => x.id === active.match.candidates[0]) : undefined;
  const events = useMemo(
    () => (execution ? replayEvents(execution, matchedPlan, paper) : []),
    [execution, matchedPlan, paper]
  );

  const entryIndex = Math.max(0, events.findIndex((event) => event.label.endsWith('entry')));

  useEffect(() => {
    setCursor(entryIndex);
    setPlaying(false);
  }, [execution?.id, entryIndex]);

  useEffect(() => {
    if (!playing) return;
    if (cursor >= events.length - 1) {
      setPlaying(false);
      return;
    }
    const id = window.setTimeout(() => setCursor((c) => c + 1), speedMs);
    return () => window.clearTimeout(id);
  }, [playing, cursor, events.length, speedMs]);

  if (!active || !execution) {
    return (
      <div className="ledger-detail-page space-y-6">
        <header className="ledger-overview-heading"><h1>Replay</h1></header>
        <section className="ledger-detail-panel min-h-56 grid content-center justify-items-center gap-3 text-center">
          <h2 className="text-base font-semibold">No executions available to replay</h2>
          <p className="text-xs text-[var(--muted)] max-w-md mx-auto">
            Complete a simulated trade in the Terminal or import a closed execution in Connections to reconstruct it here.
          </p>
          <button
            type="button"
            onClick={onGoConnections}
            className="px-4 py-2 bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-medium cursor-pointer"
          >
            Open Connections
          </button>
        </section>
      </div>
    );
  }

  const d = replayDetails(matchedPlan, execution);
  const risk = riskCheck(execution, matchedPlan);
  const gap = matchedPlan ? disciplineGap(matchedPlan, execution) : null;
  const levels = matchedPlan ? planLevels(matchedPlan) : null;
  const currentEvent = events[Math.min(cursor, Math.max(0, events.length - 1))];

  return (
    <div className="ledger-detail-page space-y-6">
      <header className="cx-hero-head">
        <div className="cx-eyebrow">Replay · step {events.length ? Math.min(cursor, events.length - 1) + 1 : 0} of {events.length}</div>
        <h1 className="cx-hero-title">
          {(() => {
            const label = currentEvent?.label ?? 'Step through a recorded execution';
            const words = label.split(' ');
            const last = words.pop();
            return words.length ? <>{words.join(' ')} <span className="cx-grad-text">{last}</span></> : <span className="cx-grad-text">{last}</span>;
          })()}
        </h1>
        <p>Step through a recorded execution.</p>
      </header>

      <section className="ledger-detail-panel flex flex-wrap items-center justify-between gap-4">
        <div className="ledger-replay-filters">
          <select
            aria-label="Execution source"
            value={sourceFilter}
            onChange={(e) => {
              setSourceFilter(e.target.value);
              setActiveId('');
            }}
            className="border border-[var(--border-strong)] bg-[var(--bg)] px-2.5 py-1.5"
          >
            <option value="all">All sources</option>
            <option value="simulation">Paper simulation</option>
            <option value="solana">Solana</option>
            <option value="metatrader">MetaTrader</option>
          </select>

          <select
            aria-label="Execution"
            value={execution.id}
            onChange={(e) => setActiveId(e.target.value)}
            className="max-w-full border border-[var(--border-strong)] bg-[var(--bg)] px-2.5 py-1.5 font-mono"
          >
            {filtered.map(({ execution: e, match: m }) => (
              <option key={e.id} value={e.id}>
                {e.market} · {e.side.toUpperCase()} · {new Date(e.openedAt).toLocaleString()} ({m.status})
              </option>
            ))}
          </select>
        </div>

      </section>

      <div className="ledger-detail-split ledger-replay-split ledger-activity-surface">
        <section className="ledger-detail-panel space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
            <div>
              <h2 className="text-sm font-semibold">Execution timeline</h2>
              <p className="text-[11px] text-[var(--muted)]">
                {execution.source === 'simulation'
                  ? 'Recorded paper simulation events'
                  : 'User-reported external execution (numerical sequence only)'}
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-xs font-mono">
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
                  className={`px-2 py-1 border cursor-pointer ${
                    speedMs === ms ? 'border-[var(--fg)] bg-[var(--bg-muted)] font-semibold' : 'border-[var(--border)] text-[var(--muted)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={cursor === 0}
              onClick={() => {
                setPlaying(false);
                setCursor((c) => Math.max(0, c - 1));
              }}
              className="p-2 border border-[var(--border)] disabled:opacity-30 cursor-pointer"
              aria-label="Previous event"
            >
              <SkipBack className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={events.length < 2}
              onClick={() => {
                if (cursor >= events.length - 1) setCursor(entryIndex);
                setPlaying((p) => !p);
              }}
              className="px-4 py-2 bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
            >
              {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {playing ? 'Pause' : 'Play'}
            </button>
            <button
              type="button"
              disabled={cursor >= events.length - 1}
              onClick={() => {
                setPlaying(false);
                setCursor((c) => Math.min(events.length - 1, c + 1));
              }}
              className="p-2 border border-[var(--border)] disabled:opacity-30 cursor-pointer"
              aria-label="Next event"
            >
              <SkipForward className="w-4 h-4" />
            </button>
            <input
              type="range"
              min={0}
              max={Math.max(0, events.length - 1)}
              value={cursor}
              onChange={(e) => {
                setPlaying(false);
                setCursor(Number(e.target.value));
              }}
              aria-label="Scrub execution event"
              aria-valuetext={currentEvent?.label}
              className="flex-1 min-w-[95px] accent-[var(--fg)]"
            />
          </div>

          {events.length > 1 && (
            <ol className="flex flex-wrap gap-2" aria-label="Execution timeline">
              {events.map((event, index) => (
                <li key={`${event.at}-${index}`}>
                  <button
                    type="button"
                    aria-current={cursor === index ? 'step' : undefined}
                    onClick={() => {
                      setPlaying(false);
                      setCursor(index);
                    }}
                    className={`ledger-button ${cursor === index ? 'ledger-button-primary' : ''}`}
                  >
                    {index + 1}. {event.label}
                  </button>
                </li>
              ))}
            </ol>
          )}

          {currentEvent && (
            <div key={cursor} className="ledger-selection-strip ledger-reveal">
              <div>
                <strong className="font-sans text-sm">{currentEvent.label}</strong>
                <span className="ml-3 text-[var(--muted)]">{new Date(currentEvent.at).toLocaleString()}</span>
              </div>
              <div>
                {currentEvent.price !== undefined && <span>Price {fmt(currentEvent.price)}</span>}
                {currentEvent.size !== undefined && <span className="ml-3">Size {fmt(currentEvent.size)}</span>}
              </div>
            </div>
          )}

        </section>

        <ReplayChart
          key={JSON.stringify([execution.id, execution.source, execution.market, execution.openedAt, execution.closedAt])}
          execution={execution}
          plan={matchedPlan}
          events={events}
          cursor={cursor}
          onSelect={(index) => {
            setPlaying(false);
            setCursor(index);
          }}
        />
      </div>

      {/* Split-Screen Plan vs. Actual Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="border border-[var(--border)] bg-[var(--bg-elevated)] p-5 space-y-3 text-xs">
          <div className="border-b border-[var(--border)] pb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold">Committed Blueprint</h3>
            <span className="font-mono text-[var(--muted)]">
              {matchedPlan ? matchedPlan.setup || matchedPlan.id.slice(0, 8) : 'Unmatched'}
            </span>
          </div>
          {matchedPlan && levels ? (
            <dl className="divide-y divide-[var(--border)] font-mono">
              {[
                ['Entry Range', `${levels.lo} – ${levels.hi}`],
                ['Planned Entry', fmt(d.plannedEntry)],
                ['Stop Loss', fmt(matchedPlan.stop)],
                ['Take Profit', fmt(matchedPlan.target)],
                ['Planned Size', fmt(d.plannedSize)],
                ['Planned Leverage', `${fmt(d.plannedLeverage)}x`],
                ['Planned Gross Risk', fmt(d.plannedRisk)],
              ].map(([k, val]) => (
                <div key={k} className="py-2.5 flex justify-between">
                  <dt className="font-sans text-[var(--muted)]">{k}</dt>
                  <dd>{val}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="text-[var(--muted)] py-4">No unique plan matched to this execution.</p>
          )}
        </section>

        <section className="border border-[var(--border)] bg-[var(--bg-elevated)] p-5 space-y-3 text-xs">
          <div className="border-b border-[var(--border)] pb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold">Actual Execution</h3>
            <span className="font-mono text-[var(--muted)]">
              {execution.source === 'simulation' ? 'Paper Fill' : `User-reported ${execution.source}`}
            </span>
          </div>
          <dl className="divide-y divide-[var(--border)] font-mono">
            {[
              ['Actual Entry', fmt(d.actualEntry)],
              ['Actual Exit', fmt(d.actualExit)],
              ['Actual Size', fmt(d.actualSize)],
              ['Actual Leverage', execution.leverage !== undefined ? `${fmt(d.actualLeverage)}x` : 'Unknown'],
              ['Risk Adherence Check', risk.status.toUpperCase()],
              ['Realized / Reported P&L', `${fmt(d.actualPnl, 2)} ${execution.source === 'simulation' ? 'USD' : execution.currency ?? ''}`],
              ['Simulated Discipline Gap', gap ? `${fmt(gap.gap, 2)} USD (Planned ${fmt(gap.planned, 2)} vs Actual ${fmt(gap.actual, 2)})` : 'Unavailable'],
            ].map(([k, val]) => (
              <div key={k} className="py-2.5 flex justify-between gap-4">
                <dt className="font-sans text-[var(--muted)]">{k}</dt>
                <dd className="text-right">{val}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      {/* Audited Execution Journal */}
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
    <section className="border border-[var(--border)] bg-[var(--bg-elevated)] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
        <h2 className="text-sm font-semibold">Audited Execution Journal ({rows.length})</h2>
        <select
          value={sourceFilter}
          onChange={(ev) => onSourceFilter(ev.target.value)}
          className="border border-[var(--border-strong)] bg-[var(--bg)] px-2.5 py-1.5 text-xs"
        >
          <option value="all">All sources</option>
          <option value="simulation">Paper simulation</option>
          <option value="solana">Solana</option>
          <option value="metatrader">MetaTrader</option>
        </select>
      </div>

      {!rows.length ? (
        <div className="py-6 text-center space-y-2 text-xs">
          <p className="text-[var(--muted)]">No executions recorded for this filter.</p>
          <button
            type="button"
            onClick={onGoConnections}
            className="px-3 py-1.5 border border-[var(--border-strong)] cursor-pointer"
          >
            Open Connections
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 divide-y divide-[var(--border)] border border-[var(--border)] max-h-80 overflow-y-auto">
            {rows.map(({ execution: rowE, match: rowM }) => (
              <button
                key={rowE.id}
                type="button"
                onClick={() => onSelectId(rowE.id)}
                className={`w-full text-left px-3 py-2.5 text-xs cursor-pointer ${
                  e?.id === rowE.id ? 'bg-[var(--bg-muted)] font-semibold' : 'hover:bg-[var(--bg)]'
                }`}
              >
                <div className="flex justify-between">
                  <span>
                    {rowE.market} · <span className="uppercase">{rowE.side}</span>
                  </span>
                  <span className="font-mono text-[11px] text-[var(--muted)]">{rowM.status}</span>
                </div>
                <div className="font-mono text-[10px] text-[var(--muted)] mt-0.5">
                  {rowE.source} · {new Date(rowE.openedAt).toLocaleString()}
                </div>
              </button>
            ))}
          </div>

          {e && (
            <div className="lg:col-span-7 border border-[var(--border)] bg-[var(--bg)] p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between border-b border-[var(--border)] pb-2">
                <strong className="text-sm">
                  {e.market} · {activeRecord?.result?.verdict.replaceAll('_', ' ') || m?.status}
                </strong>
                <span className="font-mono text-[var(--muted)]">{e.source}</span>
              </div>

              {activeRecord?.result && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[11px]">
                  {activeRecord.result.checks.map((c) => (
                    <div key={c.name} className="border border-[var(--border)] bg-[var(--bg-elevated)] p-2">
                      <div className="text-[var(--muted)] font-sans">{c.name}</div>
                      <div
                        className={`mt-0.5 uppercase font-semibold ${
                          c.status === 'pass'
                            ? 'text-[var(--fin-up)]'
                            : c.status === 'fail'
                              ? 'text-[var(--fin-down)]'
                              : 'text-[var(--muted)]'
                        }`}
                      >
                        {c.status}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {g && (
                <div className="text-[11px] text-[var(--muted)]">
                  Historical Guard {g.version === null ? '' : `v${g.version}`}:{' '}
                  {g.violations.join(' · ') || 'No confirmed rule breaches'}
                </div>
              )}

              {e.source !== 'simulation' && (
                <details className="border-t border-[var(--border)] pt-3 space-y-2">
                  <summary className="cursor-pointer font-medium">
                    Audited plan association ({m?.status})
                  </summary>
                  <div className="mt-2 space-y-2">
                    <select
                      value={choice}
                      onChange={(ev) => setChoice(ev.target.value)}
                      className="w-full border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-2.5 py-1.5 font-mono text-xs"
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
                      className="w-full border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-2 text-xs"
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
                      className="px-3 py-1.5 bg-[var(--accent)] text-[var(--accent-fg)] font-medium disabled:opacity-40 cursor-pointer"
                    >
                      Save audited correction
                    </button>
                    {msg && <p className="font-mono text-[11px]">{msg}</p>}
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
