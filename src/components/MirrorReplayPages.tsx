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
import { replayEvents, planLevels, priceScale } from '../visual-model';
import { bounds } from '../commit-model';
import { replayWindow } from '../pro-chart-model';
import { apiPost } from '../api';

const fmt = (n: number | null | undefined, dp = 4) =>
  n === null || n === undefined || !Number.isFinite(n) ? 'Unknown' : String(Number(n.toFixed(dp)));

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
      <header className="ledger-overview-heading">
        <div>
          <h1>Mirror</h1>
          <p>See which trades followed your plans.</p>
        </div>
      </header>

      <div className="grid grid-cols-2 sm:grid-cols-4 border border-[var(--border)] bg-[var(--bg-elevated)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--border)]">
        {[
          ['Discipline Score', stats.score === null ? '—' : `${stats.score} / 100`],
          ['Adherent Trades', String(stats.adherent)],
          ['Complete Evidence', `${Math.round(stats.coverage * 100)}%`],
          ['Discipline Gap', intel.gapCount ? `$${intel.gap.toFixed(2)}` : '—'],
        ].map(([k, v]) => (
          <div key={k} className="p-4">
            <div className="text-[11px] text-[var(--muted)]">{k}</div>
            <div className="font-mono text-lg font-semibold mt-1">{v}</div>
          </div>
        ))}
      </div>

      <div className="ledger-detail-split ledger-mirror-split">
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
                  Never fabricated when evidence is incomplete or unmatched
                </p>
              </div>
              <span className="font-mono text-xs">{evidenceForAxis.length} records</span>
            </div>

            {evidenceForAxis.length ? (
              <div className="divide-y divide-[var(--border)] mt-2 max-h-72 overflow-y-auto">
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
  onEditMatch,
  onGoConnections,
}: {
  w: Workspace;
  paper: Paper;
  onEditMatch: (id: string, next: string | null, reason: string, expected: number) => Promise<void>;
  onGoConnections: () => void;
}) {
  const allReports = reports(w);
  const [sourceFilter, setSourceFilter] = useState('all');
  const [activeId, setActiveId] = useState('');
  const [cursor, setCursor] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState(850);

  // Historical spot playback state
  const [candles, setCandles] = useState<{ time: number; open: number; high: number; low: number; close: number }[]>([]);
  const [candleCursor, setCandleCursor] = useState(0);
  const [candlePlay, setCandlePlay] = useState(false);
  const [candleBusy, setCandleBusy] = useState(false);
  const [candleError, setCandleError] = useState('');
  const [candlesLoaded, setCandlesLoaded] = useState(false);
  const [reviewTime] = useState(() => Date.now());

  const filtered = allReports.filter((r) => sourceFilter === 'all' || r.execution.source === sourceFilter);
  const active = filtered.find((r) => r.execution.id === activeId) ?? filtered[0] ?? null;

  const execution = active?.execution;
  const matchedPlan =
    active?.match.status === 'matched' ? w.plans.find((x) => x.id === active.match.candidates[0]) : undefined;
  const events = useMemo(
    () => (execution ? replayEvents(execution, matchedPlan, paper) : []),
    [execution, matchedPlan, paper]
  );

  useEffect(() => {
    setCursor(0);
    setPlaying(false);
    setCandles([]);
    setCandlesLoaded(false);
    setCandleError('');
    setCandlePlay(false);
    setCandleCursor(0);
  }, [execution?.id]);

  useEffect(() => {
    if (!playing) return;
    if (cursor >= events.length - 1) {
      setPlaying(false);
      return;
    }
    const id = window.setTimeout(() => setCursor((c) => c + 1), speedMs);
    return () => window.clearTimeout(id);
  }, [playing, cursor, events.length, speedMs]);

  useEffect(() => {
    if (!candlePlay) return;
    if (candleCursor >= candles.length - 1) {
      setCandlePlay(false);
      return;
    }
    const id = window.setTimeout(() => setCandleCursor((c) => c + 1), Math.max(180, speedMs / 2));
    return () => window.clearTimeout(id);
  }, [candlePlay, candleCursor, candles.length, speedMs]);

  const windowRange =
    execution?.closedAt ? replayWindow(execution.openedAt, execution.closedAt, reviewTime) : null;
  const spotSupported =
    !!execution &&
    ['SOL-PERP', 'BTC-PERP', 'ETH-PERP'].includes(execution.market) &&
    execution.source === 'simulation' &&
    windowRange !== null;

  const loadHistoricalCandles = async () => {
    if (!execution || !windowRange || !spotSupported) return;
    setCandleBusy(true);
    setCandleError('');
    try {
      const res = await apiPost('/api/market/candles', {
        market: execution.market,
        interval: windowRange.interval,
        start: windowRange.start,
        end: windowRange.end,
      });
      setCandles(res.candles || []);
      setCandleCursor(0);
      setCandlesLoaded(true);
    } catch {
      setCandleError('Historical spot candles unavailable for this window. Recorded execution events remain active.');
    } finally {
      setCandleBusy(false);
    }
  };

  if (!active || !execution) {
    return (
      <section className="border border-[var(--border)] bg-[var(--bg-elevated)] p-10 text-center space-y-3">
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
    );
  }

  const d = replayDetails(matchedPlan, execution);
  const risk = riskCheck(execution, matchedPlan);
  const gap = matchedPlan ? disciplineGap(matchedPlan, execution) : null;
  const levels = matchedPlan ? planLevels(matchedPlan) : null;
  const currentEvent = events[Math.min(cursor, Math.max(0, events.length - 1))];

  return (
    <div className="ledger-detail-page space-y-6">
      <header className="ledger-overview-heading">
        <div>
          <h1>Replay</h1>
          <p>Step through a recorded execution.</p>
        </div>
      </header>

      <section className="ledger-detail-panel flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 flex-wrap items-center gap-3 text-xs">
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

      <div className="ledger-detail-split ledger-replay-split">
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
                if (cursor >= events.length - 1) setCursor(0);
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

        <section className="ledger-detail-panel space-y-4">
          <h2 className="text-sm font-semibold">Execution prices</h2>
          <ReplayPricePlot events={events} cursor={cursor} onSelect={(index) => {
            setPlaying(false);
            setCursor(index);
          }} />

          {/* Historical Spot Candle Context (when supported) */}
          <div className="border-t border-[var(--border)] pt-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium">Historical Spot Candle Context (Coinbase Exchange)</span>
              {spotSupported ? (
                !candlesLoaded && (
                  <button
                    type="button"
                    disabled={candleBusy}
                    onClick={() => void loadHistoricalCandles()}
                    className="px-3 py-1.5 border border-[var(--border-strong)] text-xs cursor-pointer"
                  >
                    {candleBusy ? 'Loading spot candles…' : 'Load historical candles'}
                  </button>
                )
              ) : (
                <span className="text-[11px] text-[var(--muted)]">
                  Historical spot playback unavailable for this source or time window
                </span>
              )}
            </div>

            {candleError && <p className="text-xs text-[var(--fin-warn)]">{candleError}</p>}

            {candlesLoaded && candles.length > 0 && windowRange && (
              <div className="space-y-3">
                {(() => {
                  const visible = candles.slice(0, candleCursor + 1);
                  const allLevels = matchedPlan
                    ? [
                        { price: bounds(matchedPlan)[0], label: 'Entry low' },
                        { price: bounds(matchedPlan)[1], label: 'Entry high' },
                        { price: matchedPlan.stop, label: 'Stop' },
                        { price: matchedPlan.target, label: 'Target' },
                      ]
                    : [];
                  const lo = Math.min(
                    ...candles.map((c) => c.low),
                    ...allLevels.map((l) => l.price),
                    ...events.flatMap((ev) => (ev.price && ev.price > 0 ? [ev.price] : []))
                  );
                  const hi = Math.max(
                    ...candles.map((c) => c.high),
                    ...allLevels.map((l) => l.price),
                    ...events.flatMap((ev) => (ev.price && ev.price > 0 ? [ev.price] : []))
                  );
                  const pad = Math.max((hi - lo) * 0.06, hi * 0.0001);
                  const cy = (v: number) => 20 + ((hi + pad - v) / (hi - lo + 2 * pad)) * 170;
                  const cx = (t: number) =>
                    20 + ((t - windowRange.start) / Math.max(1, windowRange.end - windowRange.start)) * 440;
                  const cw = (440 * windowRange.seconds) / Math.max(1, windowRange.end - windowRange.start);

                  return (
                    <svg viewBox="0 0 560 225" className="w-full h-56 border border-[var(--border)] bg-[var(--chart-bg)]">
                      {allLevels.map((l, i) => (
                        <g key={i}>
                          <line x1="20" x2="460" y1={cy(l.price)} y2={cy(l.price)} stroke="var(--muted)" strokeDasharray="4 4" />
                          <text x="466" y={cy(l.price) + 4} fill="var(--muted)" fontSize="10" fontFamily="JetBrains Mono">
                            {l.label} {l.price}
                          </text>
                        </g>
                      ))}
                      {visible.map((c) => (
                        <g key={c.time}>
                          <line
                            x1={cx(c.time) + cw / 2}
                            x2={cx(c.time) + cw / 2}
                            y1={cy(c.high)}
                            y2={cy(c.low)}
                            stroke="var(--fg)"
                          />
                          <rect
                            x={cx(c.time) + cw * 0.18}
                            width={Math.max(1.5, cw * 0.64)}
                            y={Math.min(cy(c.open), cy(c.close))}
                            height={Math.max(1.5, Math.abs(cy(c.open) - cy(c.close)))}
                            fill={c.close >= c.open ? 'var(--chart-bull)' : 'var(--chart-bear)'}
                          />
                        </g>
                      ))}
                      {events
                        .filter((ev) => ev.price && Date.parse(ev.at) / 1000 >= windowRange.start)
                        .map((ev, i) => (
                          <circle
                            key={i}
                            cx={cx(Date.parse(ev.at) / 1000)}
                            cy={cy(ev.price!)}
                            r="4.5"
                            fill="var(--fg)"
                            stroke="var(--bg)"
                            strokeWidth="1.5"
                          >
                            <title>{`${ev.label} · ${ev.price}`}</title>
                          </circle>
                        ))}
                    </svg>
                  );
                })()}
                <div className="flex items-center gap-3 text-xs font-mono">
                  <button
                    type="button"
                    onClick={() => {
                      if (candleCursor >= candles.length - 1) setCandleCursor(0);
                      setCandlePlay((p) => !p);
                    }}
                    className="px-3 py-1 border border-[var(--border-strong)] cursor-pointer"
                  >
                    {candlePlay ? 'Pause candles' : 'Play candles'}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={candles.length - 1}
                    value={candleCursor}
                    onChange={(e) => {
                      setCandlePlay(false);
                      setCandleCursor(Number(e.target.value));
                    }}
                    aria-label="Scrub historical candles"
                    className="flex-1 accent-[var(--fg)]"
                  />
                  <span>
                    {candleCursor + 1}/{candles.length}
                  </span>
                </div>
              </div>
            )}
          </div>
        </section>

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

function ReplayPricePlot({
  events, cursor, onSelect,
}: {
  events: ReturnType<typeof replayEvents>;
  cursor: number;
  onSelect: (index: number) => void;
}) {
  const fills = events.flatMap((event, index) =>
    event.price !== undefined && Number.isFinite(event.price) && event.price > 0 ? [{ ...event, price: event.price, index }] : []
  );
  const scale = priceScale(fills.map((fill) => fill.price));
  if (!scale) return <p className="ledger-empty">No recorded prices for this execution.</p>;

  const first = Date.parse(fills[0].at);
  const duration = Date.parse(fills[fills.length - 1].at) - first;
  const x = (at: string, position: number) => 44 + 420 * (duration > 0 ? (Date.parse(at) - first) / duration : position / Math.max(1, fills.length - 1));
  const y = (price: number) => 20 + 160 * (scale.hi - price) / (scale.hi - scale.lo);

  return (
    <>
      <svg viewBox="0 0 510 200" className="ledger-replay-plot" role="img" aria-label="Recorded execution prices by time">
        {[scale.hi, (scale.hi + scale.lo) / 2, scale.lo].map((price) => (
          <g key={price}>
            <text x="4" y={y(price) + 4} fill="var(--muted)" fontSize="10">{fmt(price, 2)}</text>
            <line x1="44" x2="493" y1={y(price)} y2={y(price)} stroke="var(--border-strong)" />
          </g>
        ))}
        {fills.map((fill, position) => (
          <circle key={fill.index} cx={x(fill.at, position)} cy={y(fill.price)}
            r={fill.index === cursor ? 7 : 4}
            fill={fill.index === cursor ? 'var(--ledger-chart-focus)' : 'var(--muted)'}
            className="ledger-plot-point"
            onClick={() => onSelect(fill.index)}>
            <title>{fill.label} · {fmt(fill.price)}</title>
          </circle>
        ))}
      </svg>
      <p className="text-xs text-[var(--muted)]">Select a price point or use the timeline to inspect an event.</p>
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
