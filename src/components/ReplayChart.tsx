import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Eye, EyeOff, RotateCcw, Trash2, Undo2 } from 'lucide-react';
import { apiPost } from '../api';
import type { Execution, Plan } from '../engine';
import {
  change,
  ema,
  replayChartWindow,
  sma,
  type ChartPoint,
  type Drawing,
} from '../pro-chart-model';
import { planLevels, priceScale, type VisualEvent } from '../visual-model';

type Candle = {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
};
type ReplayRange = NonNullable<ReturnType<typeof replayChartWindow>>;
type CandleResult = { status: 'loading' | 'failed' } | { status: 'ready'; candles: Candle[] };
type Fill = VisualEvent & { price: number; time: number; index: number };
type ChartMode = 'candles' | 'line' | 'area';
type MaMode = 'none' | 'sma' | 'ema';
type ToolMode = 'cursor' | 'trend' | 'horizontal' | 'measure';
type ScaleMode = 'candles' | 'fills' | 'combined';

const PAPER_MARKETS = new Set(['SOL-PERP', 'BTC-PERP', 'ETH-PERP']);

const priceFormatter = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumSignificantDigits: 7,
});

const fmtPrice = (value: number) =>
  Number.isFinite(value)
    ? value >= 1000
      ? value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      : priceFormatter.format(value)
    : '—';

const compactFmt = (value: number | undefined) =>
  value === undefined || !Number.isFinite(value)
    ? '—'
    : value.toLocaleString('en-US', { notation: 'compact', maximumFractionDigits: 2 });

const formatTimeShort = (unixSec: number) =>
  new Date(unixSec * 1000).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });

const formatTimeAxis = (unixSec: number) =>
  new Date(unixSec * 1000).toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  });

const formatTimeHMS = (unixSec: number) =>
  new Date(unixSec * 1000).toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

const formatMoneySigned = (value: number) =>
  `${value >= 0 ? '+' : '−'}$${Math.abs(value).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

function isCandle(value: unknown): value is Candle {
  if (!value || typeof value !== 'object') return false;
  const candle = value as Candle;
  return (
    [candle.time, candle.open, candle.high, candle.low, candle.close].every(Number.isFinite) &&
    candle.low > 0 &&
    candle.low <= Math.min(candle.open, candle.close) &&
    candle.high >= Math.max(candle.open, candle.close) &&
    (candle.volume === undefined || (Number.isFinite(candle.volume) && candle.volume >= 0))
  );
}

type GuideItem = {
  id: 'target' | 'entry' | 'stop';
  label: string;
  price: number;
  stroke: string;
  dash: string;
};

function buildGuides(plan?: Plan): GuideItem[] {
  if (!plan) return [];
  const levels = planLevels(plan);
  if (!levels) return [];
  return [
    {
      id: 'target',
      label: 'TARGET',
      price: levels.target,
      stroke: 'var(--fin-up)',
      dash: '4 4',
    },
    {
      id: 'entry',
      label: 'PLAN',
      price: plan.entry,
      stroke: 'var(--cx-subtle)',
      dash: '2 4',
    },
    {
      id: 'stop',
      label: 'STOP',
      price: levels.stop,
      stroke: 'var(--fin-down)',
      dash: '4 4',
    },
  ];
}

function layoutNonOverlappingLabels<T extends { rawY: number }>(
  items: T[],
  minGap: number,
  topBound: number,
  bottomBound: number
): (T & { labelY: number })[] {
  const sorted = [...items].sort((a, b) => a.rawY - b.rawY);
  const placed: (T & { labelY: number })[] = [];
  for (const item of sorted) {
    let y = Math.max(topBound, Math.min(bottomBound, item.rawY));
    if (placed.length > 0) {
      const prev = placed[placed.length - 1];
      if (y - prev.labelY < minGap) {
        y = Math.min(bottomBound, prev.labelY + minGap);
      }
    }
    placed.push({ ...item, labelY: y });
  }
  for (let i = placed.length - 2; i >= 0; i--) {
    if (placed[i + 1].labelY - placed[i].labelY < minGap) {
      placed[i].labelY = Math.max(topBound, placed[i + 1].labelY - minGap);
    }
  }
  return placed;
}

function nearestCandleIndex(candles: Candle[], unixSec: number, bucketSec: number): number {
  if (!candles.length || !Number.isFinite(unixSec)) return 0;
  const exact = candles.findIndex((c) => unixSec >= c.time && unixSec < c.time + bucketSec);
  if (exact >= 0) return exact;
  let best = 0;
  let bestDist = Infinity;
  for (let i = 0; i < candles.length; i++) {
    const d = Math.abs(candles[i].time + bucketSec / 2 - unixSec);
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  return best;
}

export function ReplayChart({
  execution,
  plan,
  events,
  cursor,
  onSelect,
  playing = false,
  speedMs = 850,
  onSyncCursor,
  onStopPlay,
  onCandlesReady,
}: {
  execution: Execution;
  plan?: Plan;
  events: VisualEvent[];
  cursor: number;
  onSelect: (index: number) => void;
  playing?: boolean;
  speedMs?: number;
  onSyncCursor?: (index: number) => void;
  onStopPlay?: () => void;
  onCandlesReady?: (ready: boolean) => void;
}) {
  const [now, setNow] = useState(Date.now);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<CandleResult>({ status: 'loading' });
  const [hoverCandle, setHoverCandle] = useState<Candle | null>(null);
  const [hoverPoint, setHoverPoint] = useState<ChartPoint | null>(null);

  // Default full chart visible on open so -5s pre-entry -> entry -> close are all immediately readable
  const [follow, setFollow] = useState(false);
  const [fitPlan, setFitPlan] = useState(true);
  const [scaleMode, setScaleMode] = useState<ScaleMode>('candles');
  const [chartMode, setChartMode] = useState<ChartMode>('candles');
  const [maMode, setMaMode] = useState<MaMode>('none');
  const [tool, setTool] = useState<ToolMode>('cursor');
  const [drawingsByExec, setDrawingsByExec] = useState<Record<string, Drawing[]>>({});
  const [drawStart, setDrawStart] = useState<ChartPoint | null>(null);
  const [hideDrawings, setHideDrawings] = useState(false);
  const [viewModeOverride, setViewModeOverride] = useState<Record<string, 'trade' | 'candles'>>({});

  const [barPos, setBarPos] = useState(0);
  const playingRef = useRef(playing);
  playingRef.current = playing;
  const barPosRef = useRef(barPos);
  barPosRef.current = barPos;

  const drawings = drawingsByExec[execution.id] ?? [];
  const eligible = execution.source === 'simulation' && PAPER_MARKETS.has(execution.market);
  const range = eligible ? replayChartWindow(execution.openedAt, execution.closedAt, now) : null;
  const { start, end, interval } = range ?? {};

  useEffect(() => {
    setHoverCandle(null);
    setHoverPoint(null);
    setDrawStart(null);
  }, [execution.id, cursor]);

  useEffect(() => {
    setDrawStart(null);
  }, [tool]);

  useEffect(() => {
    if (start === undefined || end === undefined || interval === undefined) {
      onCandlesReady?.(false);
      return;
    }
    let current = true;
    setResult({ status: 'loading' });
    setHoverCandle(null);
    void apiPost('/api/market/candles', { market: execution.market, interval, start, end })
      .then((response) => {
        if (!current) return;
        const rows: unknown[] = Array.isArray(response?.candles) ? response.candles : [];
        const candles = rows
          .filter(isCandle)
          .filter(({ time }) => time >= start && time < end)
          .sort((a, b) => a.time - b.time);
        setResult(candles.length ? { status: 'ready', candles } : { status: 'failed' });
      })
      .catch(() => {
        if (current) setResult({ status: 'failed' });
      });
    return () => {
      current = false;
    };
  }, [execution.market, start, end, interval, revision]);

  const candleData = range && result.status === 'ready' ? result.candles : null;

  const fills: Fill[] = useMemo(
    () =>
      events.flatMap((event, index) =>
        typeof event.price === 'number' && Number.isFinite(event.price) && event.price > 0
          ? [{ ...event, price: event.price, time: Date.parse(event.at) / 1000, index }]
          : []
      ),
    [events]
  );

  const openedSec = useMemo(() => {
    const entryFill = fills.find((f) => f.label.endsWith('entry')) ?? fills[0];
    return entryFill?.time ?? Date.parse(execution.openedAt) / 1000;
  }, [fills, execution.openedAt]);

  const closedSec = useMemo(() => {
    if (execution.closedAt) {
      const parsed = Date.parse(execution.closedAt) / 1000;
      if (Number.isFinite(parsed)) return parsed;
    }
    const lastExit = [...fills].reverse().find((f) => f.label.endsWith('exit'));
    return lastExit && lastExit.time > openedSec ? lastExit.time : undefined;
  }, [execution.closedAt, fills, openedSec]);

  const tradeDurationSec = closedSec && closedSec > openedSec ? closedSec - openedSec : 0;
  const candlesCoverTrade = Boolean(
    candleData &&
      candleData.length > 0 &&
      range &&
      openedSec < range.end &&
      (!closedSec || closedSec <= range.end + range.seconds)
  );
  const autoViewMode: 'trade' | 'candles' =
    candlesCoverTrade && tradeDurationSec >= 90 ? 'candles' : 'trade';
  const viewMode: 'trade' | 'candles' =
    candleData && viewModeOverride[execution.id]
      ? viewModeOverride[execution.id]
      : candleData
        ? autoViewMode
        : 'trade';
  const showingCandles = Boolean(range && candleData && viewMode === 'candles');

  useEffect(() => {
    onCandlesReady?.(Boolean(showingCandles && candleData && candleData.length > 1));
  }, [showingCandles, candleData, onCandlesReady]);

  const guides = useMemo(() => buildGuides(plan), [plan]);

  // Detect whether real spot candles share the same price neighborhood as fills/plan (within 25%)
  const priceAligned = useMemo(() => {
    if (!candleData?.length) return true;
    const candleMid =
      (Math.min(...candleData.map((c) => c.low)) + Math.max(...candleData.map((c) => c.high))) / 2;
    const refPrices = [...fills.map((f) => f.price), ...guides.map((g) => g.price)].filter(
      (p) => Number.isFinite(p) && p > 0
    );
    if (!refPrices.length || candleMid <= 0) return true;
    const fillMid = (Math.min(...refPrices) + Math.max(...refPrices)) / 2;
    return Math.abs(fillMid - candleMid) / candleMid <= 0.25;
  }, [candleData, fills, guides]);

  // Reset scaleMode nicely when switching execution
  useEffect(() => {
    setScaleMode('candles');
  }, [execution.id]);

  // Map each event (Commitment, Entry, Reduction, Exit) to its corresponding candle index
  const eventBars = useMemo(() => {
    if (!candleData?.length || !range) return [];
    return events.map((ev) => nearestCandleIndex(candleData, Date.parse(ev.at) / 1000, range.seconds));
  }, [candleData, range, events]);

  // Sync barPos when execution/candles load or user manually selects a milestone cursor while paused
  const lastExecRef = useRef<string>('');
  useEffect(() => {
    if (!candleData?.length) return;
    if (lastExecRef.current !== execution.id) {
      lastExecRef.current = execution.id;
      const initIdx = eventBars[cursor] ?? candleData.length - 1;
      setBarPos(Math.max(0, Math.min(candleData.length - 1, initIdx)));
      return;
    }
    if (!playingRef.current) {
      const targetBar = eventBars[cursor];
      if (typeof targetBar === 'number') {
        setBarPos(Math.max(0, Math.min(candleData.length - 1, targetBar)));
      }
    }
  }, [execution.id, candleData?.length, cursor, eventBars]);

  // Candle-by-candle playback timer (runs smoothly when playing === true & candles loaded)
  useEffect(() => {
    if (!playing || !candleData || candleData.length < 2) return;

    if (barPosRef.current >= candleData.length - 1) {
      setBarPos(0);
      barPosRef.current = 0;
      onSyncCursor?.(0);
    }

    const stepDelay = Math.max(95, Math.round(speedMs / 3.5));
    const timer = window.setInterval(() => {
      const next = Math.min(candleData.length - 1, barPosRef.current + 1);
      barPosRef.current = next;
      setBarPos(next);

      let reachedEvent = 0;
      for (let i = 0; i < eventBars.length; i++) {
        if (eventBars[i] <= next) reachedEvent = i;
      }
      onSyncCursor?.(reachedEvent);

      if (next >= candleData.length - 1) {
        window.clearInterval(timer);
        onSyncCursor?.(Math.max(0, events.length - 1));
        onStopPlay?.();
      }
    }, stepDelay);

    return () => window.clearInterval(timer);
  }, [playing, candleData, speedMs, eventBars, events.length, onSyncCursor, onStopPlay]);

  const clampedBarPos = candleData?.length ? Math.max(0, Math.min(barPos, candleData.length - 1)) : 0;
  const activeBar = candleData?.[clampedBarPos] ?? null;
  const activeEvent = events[cursor];
  const eventTime = Date.parse(activeEvent?.at ?? execution.openedAt) / 1000;

  // Determine stepped Terminal Position status (Plan Ready -> Open Position -> Closed Result)
  const entryEventIndex = useMemo(() => {
    const idx = events.findIndex((e) => e.label.endsWith('entry'));
    return idx >= 0 ? idx : 0;
  }, [events]);

  const exitEventIndex = useMemo(() => {
    for (let i = events.length - 1; i >= 0; i--) {
      if (events[i].label.endsWith('exit')) return i;
    }
    return -1;
  }, [events]);

  const entryBarIdx = eventBars[entryEventIndex] ?? 0;
  const exitBarIdx = exitEventIndex >= 0 ? eventBars[exitEventIndex] ?? -1 : -1;

  const isEntered = candleData ? clampedBarPos >= entryBarIdx : cursor >= entryEventIndex;
  const isExited =
    exitEventIndex >= 0 &&
    (candleData ? exitBarIdx >= 0 && clampedBarPos >= exitBarIdx : cursor >= exitEventIndex);

  const sideDir = execution.side === 'long' ? 1 : -1;
  const displayMarkPrice =
    activeBar && (priceAligned || scaleMode === 'candles')
      ? activeBar.close
      : typeof activeEvent?.price === 'number'
        ? activeEvent.price
        : isExited && typeof execution.exit === 'number'
          ? execution.exit
          : execution.entry;

  const liveUnrealizedPnl =
    isEntered && !isExited && activeBar && priceAligned
      ? (activeBar.close - execution.entry) * sideDir * execution.size
      : null;

  const spotMoveFromEntryPct =
    isEntered && !isExited && activeBar && candleData?.[entryBarIdx]?.close
      ? ((activeBar.close - candleData[entryBarIdx].close) / candleData[entryBarIdx].close) * 100 * sideDir
      : null;

  const exitReasonWord =
    execution.exitEvidence === 'target'
      ? 'TARGET HIT'
      : execution.exitEvidence === 'stop'
        ? 'STOP HIT'
        : 'CLOSED';

  const handlePlacePoint = (pt: ChartPoint) => {
    if (tool === 'cursor') return;
    if (tool === 'horizontal') {
      setDrawingsByExec((prev) => ({
        ...prev,
        [execution.id]: [...(prev[execution.id] ?? []), { kind: 'horizontal', a: pt, b: pt }],
      }));
      setHideDrawings(false);
      return;
    }
    if (!drawStart) {
      setDrawStart(pt);
      setHideDrawings(false);
      return;
    }
    const kind = tool === 'measure' ? 'measure' : 'trend';
    setDrawingsByExec((prev) => ({
      ...prev,
      [execution.id]: [...(prev[execution.id] ?? []), { kind, a: drawStart, b: pt }],
    }));
    setDrawStart(null);
  };

  const stepBarTo = (nextBar: number) => {
    if (!candleData?.length) return;
    onStopPlay?.();
    const clamped = Math.max(0, Math.min(candleData.length - 1, nextBar));
    setBarPos(clamped);
    let reached = 0;
    for (let i = 0; i < eventBars.length; i++) {
      if (eventBars[i] <= clamped) reached = i;
    }
    onSyncCursor?.(reached);
  };

  const displayOhlc = showingCandles ? hoverCandle ?? activeBar : null;

  return (
    <div className="w-full" aria-label="Trading terminal replay snippet">
      {/* 1. Terminal Instrument & Live Stepped Position Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 pt-4 pb-3 border-b border-[var(--cx-line)]">
        <div className="flex items-center gap-3 min-w-0">
          <span className="ledger-market-orb !w-7 !h-7 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <strong className="text-sm sm:text-base font-bold tracking-tight text-[var(--cx-text)]">
                {execution.market}
              </strong>
              <span
                className={`cx-m text-[11px] font-semibold uppercase ${
                  execution.side === 'long' ? 'text-[var(--fin-up)]' : 'text-[var(--fin-down)]'
                }`}
              >
                {execution.side} {execution.leverage ?? 1}×
              </span>
              <span className="cx-m text-[11px] text-[var(--cx-muted)]">
                ·{' '}
                {showingCandles && range
                  ? `Spot ${range.interval}`
                  : 'Trade window (−5s → close)'}
              </span>
            </div>
            <div className="cx-m text-[11px] text-[var(--cx-muted)] truncate mt-0.5">
              {!isEntered ? (
                <span>
                  <strong className="text-[var(--cx-text)]">PLAN ARMED</strong>
                  {plan
                    ? ` · Entry $${fmtPrice(plan.entry)} · Stop $${fmtPrice(plan.stop)} · Target $${fmtPrice(plan.target)}`
                    : ` · Awaiting entry fill`}
                </span>
              ) : !isExited ? (
                <span>
                  <strong className="text-[var(--cx-text)]">OPEN POSITION</strong>
                  {` · ${execution.size} units @ $${fmtPrice(execution.entry)}`}
                  {plan ? ` · Stop $${fmtPrice(plan.stop)} / Target $${fmtPrice(plan.target)}` : ''}
                </span>
              ) : (
                <span>
                  <strong className="text-[var(--cx-text)]">{exitReasonWord}</strong>
                  {` · Entry $${fmtPrice(execution.entry)} → Exit $${fmtPrice(execution.exit ?? execution.entry)}`}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Stepped Quote & P&L Telemetry Readout (mirrors Terminal Quote & Position Dock) */}
        <div className="flex flex-wrap items-center gap-4 sm:gap-6 shrink-0">
          <div className="text-right">
            <div className="cx-k text-[11px]">
              {showingCandles && activeBar ? (priceAligned ? 'Mark Price' : 'Spot Ref') : 'Fill Price'}
            </div>
            <div className="cx-m text-sm font-semibold text-[var(--cx-text)]">
              ${fmtPrice(displayMarkPrice)}
            </div>
          </div>

          <div className="text-right">
            <div className="cx-k text-[11px]">
              {!isEntered ? 'Planned Size' : !isExited ? 'Unrealized' : 'Realized P&L'}
            </div>
            <div
              className={`cx-m text-sm font-semibold ${
                !isEntered
                  ? 'text-[var(--cx-text)]'
                  : !isExited
                    ? liveUnrealizedPnl !== null
                      ? liveUnrealizedPnl >= 0
                        ? 'text-[var(--fin-up)]'
                        : 'text-[var(--fin-down)]'
                      : spotMoveFromEntryPct !== null
                        ? spotMoveFromEntryPct >= 0
                          ? 'text-[var(--fin-up)]'
                          : 'text-[var(--fin-down)]'
                        : 'text-[var(--cx-text)]'
                    : typeof execution.pnl === 'number'
                      ? execution.pnl >= 0
                        ? 'text-[var(--fin-up)]'
                        : 'text-[var(--fin-down)]'
                      : 'text-[var(--cx-text)]'
              }`}
            >
              {!isEntered
                ? `${execution.size} units`
                : !isExited
                  ? liveUnrealizedPnl !== null
                    ? formatMoneySigned(liveUnrealizedPnl)
                    : spotMoveFromEntryPct !== null
                      ? `${spotMoveFromEntryPct >= 0 ? '+' : ''}${spotMoveFromEntryPct.toFixed(2)}%`
                      : 'Active'
                  : typeof execution.pnl === 'number'
                    ? formatMoneySigned(execution.pnl)
                    : 'Closed'}
            </div>
          </div>
        </div>
      </div>

      {/* 2. Terminal Chart Controls & Drawing Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-2 border-b border-[var(--cx-line)] text-[11px]">
        <div className="flex flex-wrap items-center gap-1.5">
          {candleData && range && (
            <>
              <button
                type="button"
                aria-pressed={viewMode === 'trade'}
                onClick={() => {
                  onStopPlay?.();
                  setViewModeOverride((prev) => ({ ...prev, [execution.id]: 'trade' }));
                }}
                className={`cx-pill cx-pill-btn !py-1 !px-2.5 ${viewMode === 'trade' ? 'on' : ''}`}
              >
                Trade (−5s → close)
              </button>
              <button
                type="button"
                aria-pressed={viewMode === 'candles'}
                onClick={() => {
                  onStopPlay?.();
                  setViewModeOverride((prev) => ({ ...prev, [execution.id]: 'candles' }));
                }}
                className={`cx-pill cx-pill-btn !py-1 !px-2.5 ${viewMode === 'candles' ? 'on' : ''}`}
              >
                Spot {range.interval}
              </button>
              <span className="h-3.5 w-px bg-[var(--cx-line)] mx-0.5" aria-hidden="true" />
            </>
          )}

          {(['candles', 'line', 'area'] as const).map((mode) => {
            const disabled = mode === 'candles' && !showingCandles;
            const active = showingCandles
              ? chartMode === mode
              : mode === 'candles'
                ? false
                : chartMode === 'candles'
                  ? mode === 'area'
                  : chartMode === mode;
            return (
              <button
                key={mode}
                type="button"
                disabled={disabled}
                title={disabled ? 'Switch to Spot candles to view candlesticks' : `Show ${mode} view`}
                onClick={() => setChartMode(mode)}
                aria-pressed={active}
                className={`cx-pill cx-pill-btn capitalize !py-1 !px-2.5 disabled:opacity-35 disabled:cursor-not-allowed ${
                  active ? 'on' : ''
                }`}
              >
                {mode}
              </button>
            );
          })}

          {showingCandles && (
            <>
              <span className="h-3.5 w-px bg-[var(--cx-line)] mx-0.5" aria-hidden="true" />
              {(['none', 'sma', 'ema'] as const).map((ind) => (
                <button
                  key={ind}
                  type="button"
                  onClick={() => setMaMode(ind)}
                  aria-pressed={maMode === ind}
                  className={`cx-pill cx-pill-btn cx-m uppercase !py-1 !px-2.5 ${maMode === ind ? 'on' : ''}`}
                >
                  {ind === 'none' ? 'No MA' : `${ind} 20`}
                </button>
              ))}

              <span className="h-3.5 w-px bg-[var(--cx-line)] mx-0.5" aria-hidden="true" />

              {priceAligned ? (
                <button
                  type="button"
                  aria-pressed={fitPlan}
                  onClick={() => setFitPlan((v) => !v)}
                  className={`cx-pill cx-pill-btn !py-1 !px-2.5 ${fitPlan ? 'on' : ''}`}
                  title="Auto-scale chart to frame Plan Target, Entry, and Stop"
                >
                  Fit Plan
                </button>
              ) : (
                <div className="inline-flex items-center gap-1" role="group" aria-label="Scale mode">
                  {([
                    ['candles', 'Spot Candles'],
                    ['fills', 'Fills & Plan'],
                    ['combined', 'Both'],
                  ] as const).map(([modeKey, label]) => (
                    <button
                      key={modeKey}
                      type="button"
                      aria-pressed={scaleMode === modeKey}
                      onClick={() => setScaleMode(modeKey)}
                      className={`cx-pill cx-pill-btn !py-1 !px-2.5 ${scaleMode === modeKey ? 'on' : ''}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}

              <button
                type="button"
                aria-pressed={follow}
                onClick={() => {
                  setFollow((v) => !v);
                  setHoverCandle(null);
                }}
                className={`cx-pill cx-pill-btn !py-1 !px-2.5 ${follow ? 'on' : ''}`}
                title="Hide future candles until playback reaches them"
              >
                {follow ? 'Bar-by-bar' : 'Full chart'}
              </button>
            </>
          )}

          {eligible && !candleData && result.status !== 'loading' && (
            <button
              type="button"
              className="cx-pill cx-pill-btn !py-1 !px-2.5 inline-flex items-center gap-1.5"
              onClick={() => {
                setResult({ status: 'loading' });
                setNow(Date.now());
                setRevision((value) => value + 1);
              }}
            >
              <RotateCcw size={11} />
              Load spot candles
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {([
            ['cursor', 'Cursor'],
            ['trend', 'Trendline'],
            ['horizontal', 'H-Line'],
            ['measure', 'Measure %'],
          ] as const).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTool(k)}
              aria-pressed={tool === k}
              className={`cx-pill cx-pill-btn !py-1 !px-2.5 ${tool === k ? 'on' : ''}`}
            >
              {label}
            </button>
          ))}

          {drawings.length > 0 && (
            <>
              <span className="h-3.5 w-px bg-[var(--cx-line)] mx-0.5" aria-hidden="true" />
              <button
                type="button"
                onClick={() => setHideDrawings((v) => !v)}
                aria-label={hideDrawings ? 'Show drawings' : 'Hide drawings'}
                title={hideDrawings ? 'Show drawings' : 'Hide drawings'}
                className="cx-pill cx-pill-btn !py-1 !px-2"
              >
                {hideDrawings ? <EyeOff size={12} /> : <Eye size={12} />}
              </button>
              <button
                type="button"
                onClick={() =>
                  setDrawingsByExec((prev) => ({
                    ...prev,
                    [execution.id]: (prev[execution.id] ?? []).slice(0, -1),
                  }))
                }
                aria-label="Undo last drawing"
                title="Undo last drawing"
                className="cx-pill cx-pill-btn !py-1 !px-2"
              >
                <Undo2 size={12} />
              </button>
              <button
                type="button"
                onClick={() => {
                  setDrawingsByExec((prev) => ({ ...prev, [execution.id]: [] }));
                  setDrawStart(null);
                }}
                aria-label="Clear drawings"
                title="Clear drawings"
                className="cx-pill cx-pill-btn !py-1 !px-2"
              >
                <Trash2 size={12} />
              </button>
            </>
          )}
        </div>
      </div>

      {/* 3. Live Stepped O · H · L · C · V Strip + Candle Stepper */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-1.5 border-b border-[var(--cx-line)] bg-[var(--bg)]/40 text-[11px] cx-m text-[var(--cx-muted)]">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
          {displayOhlc ? (
            <>
              <span className="text-[var(--cx-subtle)]">{formatTimeShort(displayOhlc.time)}</span>
              <span>
                O <strong className="text-[var(--cx-text)] font-medium">{fmtPrice(displayOhlc.open)}</strong>
              </span>
              <span>
                H <strong className="text-[var(--cx-text)] font-medium">{fmtPrice(displayOhlc.high)}</strong>
              </span>
              <span>
                L <strong className="text-[var(--cx-text)] font-medium">{fmtPrice(displayOhlc.low)}</strong>
              </span>
              <span>
                C <strong className="text-[var(--cx-text)] font-medium">{fmtPrice(displayOhlc.close)}</strong>
              </span>
              {displayOhlc.volume !== undefined && (
                <span>
                  V <strong className="text-[var(--cx-text)] font-medium">{compactFmt(displayOhlc.volume)}</strong>
                </span>
              )}
            </>
          ) : hoverPoint ? (
            <span>
              {formatTimeShort(hoverPoint.time)} ·{' '}
              <strong className="text-[var(--cx-text)] font-medium">${fmtPrice(hoverPoint.price)}</strong>
              {drawStart && tool !== 'cursor' && (
                <span className="text-[var(--cx-subtle)]">
                  {' '}
                  · Delta {change(drawStart.price, hoverPoint.price)?.toFixed(2) ?? '0.00'}% (click to finish)
                </span>
              )}
            </span>
          ) : activeEvent ? (
            <span>
              <span className="text-[var(--cx-text)]">{activeEvent.label}</span>
              {typeof activeEvent.price === 'number' && ` · $${fmtPrice(activeEvent.price)}`}
              {typeof activeEvent.size === 'number' && ` · ${activeEvent.size.toFixed(2)} units`}
              {Number.isFinite(eventTime) && ` · ${formatTimeShort(eventTime)}`}
            </span>
          ) : (
            <span>Inspect planned levels vs recorded fills</span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {showingCandles && candleData && !priceAligned && scaleMode === 'candles' && (
            <span className="hidden md:inline text-[11px] text-[var(--cx-subtle)]">
              Seed fills (${fmtPrice(execution.entry)}) differ from spot ref · timestamps aligned
            </span>
          )}
          {showingCandles && candleData && candleData.length > 1 && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Previous candle"
                disabled={clampedBarPos <= 0}
                onClick={() => stepBarTo(clampedBarPos - 1)}
                className="p-1 rounded border border-[var(--cx-line)] text-[var(--cx-muted)] hover:text-[var(--cx-text)] disabled:opacity-30 cursor-pointer"
              >
                <ChevronLeft size={12} />
              </button>
              <span className="px-1 text-[10.5px] text-[var(--cx-subtle)]">
                Bar {clampedBarPos + 1}/{candleData.length}
              </span>
              <button
                type="button"
                aria-label="Next candle"
                disabled={clampedBarPos >= candleData.length - 1}
                onClick={() => stepBarTo(clampedBarPos + 1)}
                className="p-1 rounded border border-[var(--cx-line)] text-[var(--cx-muted)] hover:text-[var(--cx-text)] disabled:opacity-30 cursor-pointer"
              >
                <ChevronRight size={12} />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 4. Main Terminal Chart Viewport */}
      <div className="p-3 sm:p-4">
        {showingCandles && range && candleData ? (
          scaleMode === 'fills' && !priceAligned ? (
            <RecordedPlot
              execution={execution}
              plan={plan}
              guides={guides}
              fills={fills}
              cursor={cursor}
              playing={playing}
              speedMs={speedMs}
              isEntered={isEntered}
              isExited={isExited}
              chartMode={chartMode === 'candles' ? 'area' : chartMode}
              tool={tool}
              drawings={hideDrawings ? [] : drawings}
              drawStart={drawStart}
              onHoverPoint={setHoverPoint}
              onPlacePoint={handlePlacePoint}
              onSelect={onSelect}
            />
          ) : (
            <HistoricalPlot
              execution={execution}
              candles={candleData}
              range={range}
              openedAt={openedSec}
              closedAt={closedSec}
              plan={plan}
              guides={guides}
              fills={fills}
              cursor={cursor}
              barPos={clampedBarPos}
              entryBarIdx={entryBarIdx}
              exitBarIdx={exitBarIdx}
              isEntered={isEntered}
              isExited={isExited}
              follow={follow}
              fitPlan={fitPlan}
              priceAligned={priceAligned || scaleMode === 'combined'}
              chartMode={chartMode}
              maMode={maMode}
              tool={tool}
              drawings={hideDrawings ? [] : drawings}
              drawStart={drawStart}
              onHover={(c, pt) => {
                setHoverCandle(c);
                setHoverPoint(pt);
              }}
              onPlacePoint={handlePlacePoint}
              onSelect={(fillIdx) => {
                onStopPlay?.();
                onSelect(fillIdx);
              }}
            />
          )
        ) : (
          <RecordedPlot
            execution={execution}
            plan={plan}
            guides={guides}
            fills={fills}
            cursor={cursor}
            playing={playing}
            speedMs={speedMs}
            isEntered={isEntered}
            isExited={isExited}
            chartMode={chartMode === 'candles' ? 'area' : chartMode}
            tool={tool}
            drawings={hideDrawings ? [] : drawings}
            drawStart={drawStart}
            onHoverPoint={setHoverPoint}
            onPlacePoint={handlePlacePoint}
            onSelect={onSelect}
          />
        )}
      </div>
    </div>
  );
}

function renderDrawingsLayer({
  drawings,
  drawStart,
  hoverPoint,
  tool,
  left,
  right,
  x,
  y,
}: {
  drawings: Drawing[];
  drawStart: ChartPoint | null;
  hoverPoint: ChartPoint | null;
  tool: ToolMode;
  left: number;
  right: number;
  x: (time: number) => number;
  y: (price: number) => number;
}) {
  return (
    <g pointerEvents="none">
      {drawings.map((m, i) => {
        if (m.kind === 'horizontal') {
          const hy = y(m.a.price);
          return (
            <g key={i}>
              <line
                x1={left}
                x2={right}
                y1={hy}
                y2={hy}
                stroke="var(--cx-text)"
                strokeOpacity="0.72"
                strokeWidth="1.25"
                strokeDasharray="6 3"
              />
              <text
                x={right - 6}
                y={hy - 4}
                textAnchor="end"
                fill="var(--cx-text)"
                fontSize="10"
                className="cx-m"
              >
                {fmtPrice(m.a.price)}
              </text>
            </g>
          );
        }
        const ax = x(m.a.time);
        const bx = x(m.b.time);
        const ay = y(m.a.price);
        const by = y(m.b.price);
        const pct = change(m.a.price, m.b.price);
        return (
          <g key={i}>
            <line
              x1={ax}
              y1={ay}
              x2={bx}
              y2={by}
              stroke="var(--cx-text)"
              strokeOpacity="0.9"
              strokeWidth="1.6"
              strokeDasharray={m.kind === 'measure' ? '4 3' : undefined}
            />
            <circle cx={ax} cy={ay} r="3" fill="var(--cx-text)" />
            <circle cx={bx} cy={by} r="3" fill="var(--cx-text)" />
            {m.kind === 'measure' && pct !== null && (
              <text
                x={(ax + bx) / 2}
                y={(ay + by) / 2 - 8}
                textAnchor="middle"
                fill="var(--cx-text)"
                fontSize="10.5"
                fontWeight="600"
                className="cx-m"
              >
                {pct >= 0 ? '+' : ''}
                {pct.toFixed(2)}%
              </text>
            )}
          </g>
        );
      })}

      {drawStart && (
        <g>
          <circle cx={x(drawStart.time)} cy={y(drawStart.price)} r="4.5" fill="var(--cx-text)" />
          {hoverPoint && (tool === 'trend' || tool === 'measure') && (
            <line
              x1={x(drawStart.time)}
              y1={y(drawStart.price)}
              x2={x(hoverPoint.time)}
              y2={y(hoverPoint.price)}
              stroke="var(--cx-text)"
              strokeOpacity="0.65"
              strokeWidth="1.4"
              strokeDasharray="4 3"
            />
          )}
        </g>
      )}
    </g>
  );
}

function HistoricalPlot({
  execution,
  candles,
  range,
  openedAt,
  closedAt,
  plan,
  guides,
  fills,
  cursor,
  barPos,
  entryBarIdx,
  exitBarIdx,
  isEntered,
  isExited,
  follow,
  fitPlan,
  priceAligned,
  chartMode,
  maMode,
  tool,
  drawings,
  drawStart,
  onHover,
  onPlacePoint,
  onSelect,
}: {
  execution: Execution;
  candles: Candle[];
  range: ReplayRange;
  openedAt: number;
  closedAt?: number;
  plan?: Plan;
  guides: GuideItem[];
  fills: Fill[];
  cursor: number;
  barPos: number;
  entryBarIdx: number;
  exitBarIdx: number;
  isEntered: boolean;
  isExited: boolean;
  follow: boolean;
  fitPlan: boolean;
  priceAligned: boolean;
  chartMode: ChartMode;
  maMode: MaMode;
  tool: ToolMode;
  drawings: Drawing[];
  drawStart: ChartPoint | null;
  onHover: (candle: Candle | null, point: ChartPoint | null) => void;
  onPlacePoint: (point: ChartPoint) => void;
  onSelect: (index: number) => void;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [hoverPt, setHoverPt] = useState<ChartPoint | null>(null);
  const clipId = useId();
  const areaGradId = useId();

  const chartEnd = Math.max(closedAt ?? openedAt, openedAt, range.end);
  const inWindow = fills.filter((fill) => fill.time >= range.start && fill.time <= chartEnd);

  const revealedCandles = follow ? candles.slice(0, barPos + 1) : candles;
  const activeCandle = candles[barPos] ?? candles[candles.length - 1];
  const activeTime = activeCandle ? activeCandle.time + range.seconds : chartEnd;

  const scale = priceScale([
    ...candles.flatMap((c) => [c.low, c.high]),
    ...(priceAligned ? inWindow.map((f) => f.price) : []),
    ...(priceAligned && fitPlan ? guides.map((g) => g.price) : []),
    ...drawings.flatMap((d) => [d.a.price, d.b.price]),
  ]);
  if (!scale) return null;

  const hasVolume = candles.some((c) => typeof c.volume === 'number' && c.volume > 0);
  const left = 16;
  const right = 804;
  const top = 18;
  const priceBottom = hasVolume ? 242 : 292;
  const dividerY = 249;
  const volBottom = 294;
  const bottom = hasVolume ? volBottom : priceBottom;
  const plotW = right - left;
  const plotH = priceBottom - top;

  const x = (time: number) =>
    left + (plotW * (time - range.start)) / Math.max(1, chartEnd - range.start);
  const y = (price: number) =>
    top + (plotH * (scale.hi - price)) / Math.max(1e-9, scale.hi - scale.lo);

  const stepPx = (plotW * range.seconds) / Math.max(1, chartEnd - range.start);
  const barW = Math.max(2.5, Math.min(13, stepPx * 0.66));
  const maxVol = hasVolume ? Math.max(1, ...candles.map((c) => c.volume ?? 0)) : 1;

  const closes = candles.map((c) => c.close);
  const maValues =
    maMode === 'sma'
      ? sma(closes, Math.min(20, Math.max(2, candles.length)))
      : maMode === 'ema'
        ? ema(closes, Math.min(20, Math.max(2, candles.length)))
        : [];

  const visibleGuides = priceAligned
    ? layoutNonOverlappingLabels(
        guides
          .filter((g) => g.price >= scale.lo && g.price <= scale.hi)
          .map((g) => ({ ...g, rawY: y(g.price) })),
        14,
        top + 8,
        priceBottom - 6
      )
    : [];

  const visibleFills = inWindow.filter((fill) => {
    if (!follow) return true;
    const fillBar = nearestCandleIndex(candles, fill.time, range.seconds);
    return fillBar <= barPos;
  });

  const fillPath = visibleFills
    .map((f) => `${x(f.time).toFixed(1)},${y(f.price).toFixed(1)}`)
    .join(' ');

  const closeLinePoints = revealedCandles
    .map((c) => `${x(c.time + range.seconds / 2).toFixed(1)},${y(c.close).toFixed(1)}`)
    .join(' ');
  const closeAreaPath =
    revealedCandles.length > 1
      ? `M ${x(revealedCandles[0].time + range.seconds / 2).toFixed(1)} ${y(revealedCandles[0].close).toFixed(1)} ` +
        revealedCandles
          .slice(1)
          .map((c) => `L ${x(c.time + range.seconds / 2).toFixed(1)} ${y(c.close).toFixed(1)}`)
          .join(' ') +
        ` L ${x(revealedCandles[revealedCandles.length - 1].time + range.seconds / 2).toFixed(1)} ${priceBottom} L ${x(revealedCandles[0].time + range.seconds / 2).toFixed(1)} ${priceBottom} Z`
      : '';

  const maPoints = candles
    .flatMap((c, i) => {
      if (follow && i > barPos) return [];
      const val = maValues[i];
      return val === null || val === undefined
        ? []
        : [`${x(c.time + range.seconds / 2).toFixed(1)},${y(val).toFixed(1)}`];
    })
    .join(' ');

  const timeTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => range.start + (chartEnd - range.start) * t);

  const hovered = hoverIdx !== null && candles[hoverIdx] ? candles[hoverIdx] : null;
  const targetGuide = visibleGuides.find((g) => g.id === 'target');
  const entryGuide = visibleGuides.find((g) => g.id === 'entry');
  const stopGuide = visibleGuides.find((g) => g.id === 'stop');

  const activeMarkY = activeCandle ? y(activeCandle.close) : null;
  const playheadX = activeCandle ? x(activeCandle.time + range.seconds / 2) : null;

  const entryFill = visibleFills.find((f) => f.label.endsWith('entry'));
  const exitFill = visibleFills.find((f) => f.label.endsWith('exit'));

  const pointerToChartPoint = (e: React.PointerEvent<SVGSVGElement>): ChartPoint | null => {
    const rect = e.currentTarget.getBoundingClientRect();
    const svgX = ((e.clientX - rect.left) / rect.width) * 920;
    const svgY = ((e.clientY - rect.top) / rect.height) * 334;
    if (svgX < left || svgX > right || svgY < top || svgY > priceBottom) return null;
    const tAtCursor = range.start + ((svgX - left) / plotW) * (chartEnd - range.start);
    const pAtCursor = scale.hi - ((svgY - top) / plotH) * (scale.hi - scale.lo);
    return { time: tAtCursor, price: pAtCursor };
  };

  return (
    <svg
      viewBox="0 0 920 334"
      className={`w-full h-auto block select-none ${tool !== 'cursor' ? 'cursor-crosshair' : ''}`}
      role="img"
      aria-label="Trading terminal replay chart with candlesticks and trade markers"
      onPointerLeave={() => {
        setHoverIdx(null);
        setHoverPt(null);
        onHover(null, null);
      }}
      onPointerMove={(e) => {
        const pt = pointerToChartPoint(e);
        if (!pt) {
          setHoverIdx(null);
          setHoverPt(null);
          onHover(null, null);
          return;
        }
        setHoverPt(pt);
        const searchList = follow ? revealedCandles : candles;
        if (tool === 'cursor' && searchList.length > 0) {
          let best = 0;
          let bestDist = Infinity;
          for (let i = 0; i < searchList.length; i++) {
            const d = Math.abs(searchList[i].time + range.seconds / 2 - pt.time);
            if (d < bestDist) {
              bestDist = d;
              best = i;
            }
          }
          setHoverIdx(best);
          onHover(searchList[best], pt);
        } else {
          setHoverIdx(null);
          onHover(null, pt);
        }
      }}
      onPointerDown={(e) => {
        if (tool === 'cursor') return;
        const pt = pointerToChartPoint(e);
        if (pt) onPlacePoint(pt);
      }}
    >
      <defs>
        <clipPath id={clipId}>
          <rect x={left} y={top} width={plotW} height={plotH} />
        </clipPath>
        <linearGradient id={areaGradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--cx-text)" stopOpacity="0.16" />
          <stop offset="100%" stopColor="var(--cx-text)" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Terminal Chart Surface */}
      <rect x={left - 4} y={top - 6} width={plotW + 106} height={bottom - top + 12} rx="8" fill="var(--chart-bg)" />

      {/* Plan Reward / Risk / Live Open Position P&L Zones */}
      <g clipPath={`url(#${clipId})`}>
        {priceAligned && plan && entryGuide && targetGuide && (
          <rect
            x={left}
            width={plotW}
            y={Math.min(y(entryGuide.price), y(targetGuide.price))}
            height={Math.abs(y(entryGuide.price) - y(targetGuide.price))}
            fill="var(--fin-up)"
            fillOpacity="0.055"
          />
        )}
        {priceAligned && plan && entryGuide && stopGuide && (
          <rect
            x={left}
            width={plotW}
            y={Math.min(y(entryGuide.price), y(stopGuide.price))}
            height={Math.abs(y(entryGuide.price) - y(stopGuide.price))}
            fill="var(--fin-down)"
            fillOpacity="0.055"
          />
        )}
        {priceAligned && plan?.entryMin && plan?.entryMax && (
          <rect
            x={left}
            width={plotW}
            y={Math.min(y(plan.entryMin), y(plan.entryMax))}
            height={Math.max(2, Math.abs(y(plan.entryMin) - y(plan.entryMax)))}
            fill="var(--cx-text)"
            fillOpacity="0.07"
          />
        )}

        {/* Live Unrealized P&L Shaded Band Between Entry and Current Replay Candle */}
        {priceAligned && isEntered && !isExited && activeCandle && (
          <rect
            x={x(candles[entryBarIdx]?.time ?? activeTime)}
            width={Math.max(
              4,
              (playheadX ?? right) - x(candles[entryBarIdx]?.time ?? activeTime)
            )}
            y={Math.min(y(execution.entry), y(activeCandle.close))}
            height={Math.max(2, Math.abs(y(execution.entry) - y(activeCandle.close)))}
            fill={
              (activeCandle.close - execution.entry) * (execution.side === 'long' ? 1 : -1) >= 0
                ? 'var(--fin-up)'
                : 'var(--fin-down)'
            }
            fillOpacity="0.11"
          />
        )}

        {/* Holding Session Window Band (especially helpful when seeded prices differ from spot candles) */}
        {isEntered && candles[entryBarIdx] && (
          <rect
            x={x(candles[entryBarIdx].time + range.seconds / 2)}
            width={Math.max(
              3,
              (isExited && exitBarIdx >= 0 && candles[exitBarIdx]
                ? x(candles[exitBarIdx].time + range.seconds / 2)
                : playheadX ?? x(candles[entryBarIdx].time + range.seconds / 2)) -
                x(candles[entryBarIdx].time + range.seconds / 2)
            )}
            y={top}
            height={plotH}
            fill="var(--cx-text)"
            fillOpacity="0.035"
          />
        )}
      </g>

      {/* Horizontal Hairline Grid & Right Price Rail */}
      {[0, 0.25, 0.5, 0.75, 1].map((fraction) => {
        const price = scale.hi - (scale.hi - scale.lo) * fraction;
        const py = y(price);
        return (
          <g key={fraction}>
            <line x1={left} x2={right} y1={py} y2={py} stroke="var(--cx-line)" strokeWidth="1" />
            <text
              x={right + 10}
              y={py + 3.5}
              textAnchor="start"
              fill="var(--cx-dim)"
              fontSize="10"
              className="cx-m"
            >
              {fmtPrice(price)}
            </text>
          </g>
        );
      })}

      {/* Volume Sub-Band Divider */}
      {hasVolume && (
        <line
          x1={left}
          x2={right}
          y1={dividerY}
          y2={dividerY}
          stroke="var(--cx-line)"
          strokeOpacity="0.7"
          strokeWidth="1"
        />
      )}

      {/* Planned Level Guides */}
      {visibleGuides.map((g) => (
        <g key={g.id}>
          <line
            x1={left}
            x2={right}
            y1={g.rawY}
            y2={g.rawY}
            stroke={g.stroke}
            strokeOpacity="0.65"
            strokeWidth="1.15"
            strokeDasharray={g.dash}
          />
          <text
            x={right + 10}
            y={g.labelY + 3.5}
            textAnchor="start"
            fill={g.stroke}
            fontSize="9.5"
            fontWeight="700"
            className="cx-m"
          >
            {g.label} {fmtPrice(g.price)}
          </text>
        </g>
      ))}

      {/* Active Entry Price Horizontal Guide Line When In Position */}
      {priceAligned && isEntered && execution.entry >= scale.lo && execution.entry <= scale.hi && (
        <line
          x1={left}
          x2={right}
          y1={y(execution.entry)}
          y2={y(execution.entry)}
          stroke={execution.side === 'long' ? 'var(--fin-up)' : 'var(--fin-down)'}
          strokeOpacity="0.82"
          strokeWidth="1.4"
        />
      )}

      {/* Price Series: Candlesticks / Line / Area */}
      <g clipPath={`url(#${clipId})`}>
        {chartMode === 'candles' ? (
          revealedCandles.map((bar, index) => {
            const cx = x(bar.time + range.seconds / 2);
            const up = bar.close >= bar.open;
            const color = up ? 'var(--chart-bull)' : 'var(--chart-bear)';
            const bodyTop = Math.min(y(bar.open), y(bar.close));
            const bodyH = Math.max(1.5, Math.abs(y(bar.open) - y(bar.close)));
            const isHovered = hoverIdx === index;
            const isActiveBar = follow && index === barPos;

            return (
              <g key={bar.time} opacity={isHovered || isActiveBar ? 1 : 0.9}>
                <line
                  x1={cx}
                  x2={cx}
                  y1={y(bar.high)}
                  y2={y(bar.low)}
                  stroke={color}
                  strokeWidth={isHovered || isActiveBar ? 1.6 : 1.15}
                />
                <rect x={cx - barW / 2} y={bodyTop} width={barW} height={bodyH} rx="1.2" fill={color} />
              </g>
            );
          })
        ) : (
          <>
            {chartMode === 'area' && closeAreaPath && (
              <path d={closeAreaPath} fill={`url(#${areaGradId})`} />
            )}
            {revealedCandles.length > 1 && (
              <polyline
                points={closeLinePoints}
                fill="none"
                stroke="var(--cx-text)"
                strokeOpacity="0.92"
                strokeWidth="1.9"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            )}
          </>
        )}

        {/* SMA / EMA Trend Overlay */}
        {maMode !== 'none' && maPoints && (
          <polyline
            points={maPoints}
            fill="none"
            stroke="var(--cx-subtle)"
            strokeOpacity="0.82"
            strokeWidth="1.35"
            strokeDasharray="4 2"
          />
        )}

        {/* User Trendlines / H-Lines / Measure */}
        {renderDrawingsLayer({
          drawings,
          drawStart,
          hoverPoint: hoverPt,
          tool,
          left,
          right,
          x,
          y,
        })}

        {/* Playback Head Beam */}
        {playheadX !== null && (
          <line
            x1={playheadX}
            x2={playheadX}
            y1={top}
            y2={priceBottom}
            stroke="var(--cx-text)"
            strokeOpacity="0.22"
            strokeWidth="1"
            strokeDasharray="2 3"
          />
        )}

        {/* Hover Crosshair */}
        {(hovered || (tool !== 'cursor' && hoverPt)) && (
          <g pointerEvents="none">
            <line
              x1={hovered ? x(hovered.time + range.seconds / 2) : x(hoverPt!.time)}
              x2={hovered ? x(hovered.time + range.seconds / 2) : x(hoverPt!.time)}
              y1={top}
              y2={priceBottom}
              stroke="var(--cx-subtle)"
              strokeOpacity="0.35"
              strokeDasharray="3 3"
            />
            <line
              x1={left}
              x2={right}
              y1={hovered ? y(hovered.close) : y(hoverPt!.price)}
              y2={hovered ? y(hovered.close) : y(hoverPt!.price)}
              stroke="var(--cx-subtle)"
              strokeOpacity="0.28"
              strokeDasharray="3 3"
            />
          </g>
        )}

        {/* Trajectory Connector Between Recorded Fills */}
        {priceAligned && visibleFills.length > 1 && (
          <polyline
            points={fillPath}
            fill="none"
            stroke="var(--cx-text)"
            strokeOpacity="0.65"
            strokeWidth="1.4"
            strokeDasharray="3 3"
          />
        )}

        {/* Midpoint P&L Label on Entry -> Exit Line */}
        {priceAligned && entryFill && exitFill && typeof execution.pnl === 'number' && (
          <text
            x={(x(entryFill.time) + x(exitFill.time)) / 2}
            y={(y(entryFill.price) + y(exitFill.price)) / 2 - 7}
            textAnchor="middle"
            fill={execution.pnl >= 0 ? 'var(--fin-up)' : 'var(--fin-down)'}
            fontSize="10"
            fontWeight="700"
            className="cx-m"
          >
            {formatMoneySigned(execution.pnl)}
          </text>
        )}

        {/* Execution Pins (Price-Exact when aligned, Time-Aligned on Candle when spot diverged) */}
        {visibleFills.map((fill) => {
          const fillBarIdx = nearestCandleIndex(candles, fill.time, range.seconds);
          const candleRef = candles[fillBarIdx];
          const fx = priceAligned
            ? x(fill.time)
            : x((candleRef?.time ?? fill.time) + range.seconds / 2);
          const fy = priceAligned
            ? y(fill.price)
            : fill.label.endsWith('entry')
              ? Math.min(priceBottom - 16, y(candleRef?.low ?? scale.lo) + 12)
              : Math.max(top + 16, y(candleRef?.high ?? scale.hi) - 12);

          const active = fill.index === cursor;
          const isEntry = fill.label.endsWith('entry');
          const isExit = fill.label.endsWith('exit');
          const isLong = execution.side === 'long';
          const arrowUp = (isEntry && isLong) || (!isEntry && !isLong);
          const markerColor = isEntry
            ? isLong
              ? 'var(--fin-up)'
              : 'var(--fin-down)'
            : isExit && typeof execution.pnl === 'number'
              ? execution.pnl >= 0
                ? 'var(--fin-up)'
                : 'var(--fin-down)'
              : 'var(--cx-text)';
          const roleWord = isEntry
            ? isLong
              ? 'BUY'
              : 'SELL'
            : isExit
              ? execution.exitEvidence === 'stop'
                ? 'STOP'
                : execution.exitEvidence === 'target'
                  ? 'TARGET'
                  : 'EXIT'
              : 'REDUCE';
          const triPts = arrowUp
            ? `${fx},${fy - 6.5} ${fx - 5.5},${fy + 4.5} ${fx + 5.5},${fy + 4.5}`
            : `${fx},${fy + 6.5} ${fx - 5.5},${fy - 4.5} ${fx + 5.5},${fy - 4.5}`;
          const tagY = arrowUp
            ? Math.min(priceBottom - 7, fy + 18)
            : Math.max(top + 12, fy - 12);

          return (
            <g
              key={fill.index}
              className="cursor-pointer"
              onPointerDown={(e) => {
                if (tool === 'cursor') e.stopPropagation();
              }}
              onClick={() => {
                if (tool === 'cursor') onSelect(fill.index);
              }}
            >
              <line
                x1={fx}
                x2={fx}
                y1={top}
                y2={priceBottom}
                stroke={markerColor}
                strokeOpacity={active ? 0.55 : 0.25}
                strokeWidth={active ? 1.25 : 1}
                strokeDasharray="2 3"
              />
              {active && (
                <circle
                  cx={fx}
                  cy={fy}
                  r={13}
                  fill={markerColor}
                  fillOpacity="0.16"
                  stroke={markerColor}
                  strokeOpacity="0.55"
                  strokeWidth="1.25"
                />
              )}
              <polygon
                points={triPts}
                fill={markerColor}
                stroke="var(--chart-bg)"
                strokeWidth="1.2"
              />
              <text
                x={Math.max(left + 48, Math.min(right - 48, fx))}
                y={tagY}
                textAnchor="middle"
                fill={active ? markerColor : 'var(--cx-subtle)'}
                fontSize={active ? '10' : '9.5'}
                fontWeight="700"
                className="cx-m"
              >
                {roleWord} ${fmtPrice(fill.price)}
              </text>
              <title>
                {fill.label} · {formatTimeShort(fill.time)} · ${fmtPrice(fill.price)}
              </title>
            </g>
          );
        })}
      </g>

      {/* Dedicated Bottom Volume Sub-Band */}
      {hasVolume &&
        revealedCandles.map((bar, index) => {
          const cx = x(bar.time + range.seconds / 2);
          const up = bar.close >= bar.open;
          const color = up ? 'var(--chart-bull)' : 'var(--chart-bear)';
          const volH = ((bar.volume ?? 0) / maxVol) * 38;
          return (
            <rect
              key={`vol-${bar.time}`}
              x={cx - barW / 2}
              y={volBottom - volH}
              width={barW}
              height={Math.max(1, volH)}
              rx="1"
              fill={color}
              opacity={hoverIdx === index || (follow && index === barPos) ? 0.55 : 0.32}
            />
          );
        })}

      {/* Live Stepped Mark Price Line & Right-Rail Pill (mirrors TerminalPage) */}
      {activeCandle && activeMarkY !== null && activeCandle.close >= scale.lo && activeCandle.close <= scale.hi && (
        <g pointerEvents="none">
          <line
            x1={left}
            x2={right}
            y1={activeMarkY}
            y2={activeMarkY}
            stroke="var(--cx-text)"
            strokeOpacity="0.45"
            strokeDasharray="2 3"
          />
          <rect
            x={right + 6}
            y={Math.max(top, Math.min(priceBottom - 16, activeMarkY - 8))}
            width="80"
            height="16"
            rx="3"
            fill="var(--cx-text)"
          />
          <text
            x={right + 11}
            y={Math.max(top, Math.min(priceBottom - 16, activeMarkY - 8)) + 11.5}
            fill="var(--bg)"
            fontSize="9.5"
            fontWeight="700"
            className="cx-m"
          >
            {fmtPrice(activeCandle.close)}
          </text>
        </g>
      )}

      {/* Bottom Time Axis */}
      <line x1={left} x2={right} y1={bottom} y2={bottom} stroke="var(--cx-line)" strokeWidth="1" />
      {timeTicks.map((t, i) => (
        <text
          key={i}
          x={x(t)}
          y={bottom + 18}
          textAnchor={i === 0 ? 'start' : i === timeTicks.length - 1 ? 'end' : 'middle'}
          fill="var(--cx-dim)"
          fontSize="10"
          className="cx-m"
        >
          {i === 0 || i === timeTicks.length - 1 ? formatTimeShort(t) : formatTimeAxis(t)}
        </text>
      ))}
    </svg>
  );
}

function RecordedPlot({
  execution,
  plan,
  guides,
  fills,
  cursor,
  playing,
  speedMs,
  isEntered,
  isExited,
  chartMode,
  tool,
  drawings,
  drawStart,
  onHoverPoint,
  onPlacePoint,
  onSelect,
}: {
  execution: Execution;
  plan?: Plan;
  guides: GuideItem[];
  fills: Fill[];
  cursor: number;
  playing: boolean;
  speedMs: number;
  isEntered: boolean;
  isExited: boolean;
  chartMode: 'line' | 'area';
  tool: ToolMode;
  drawings: Drawing[];
  drawStart: ChartPoint | null;
  onHoverPoint: (pt: ChartPoint | null) => void;
  onPlacePoint: (pt: ChartPoint) => void;
  onSelect: (index: number) => void;
}) {
  const [hoverPt, setHoverPt] = useState<ChartPoint | null>(null);
  const [playRatio, setPlayRatio] = useState<number>(1);
  const gradId = useId();
  const clipId = useId();

  useEffect(() => {
    if (!playing) {
      setPlayRatio(1);
      return;
    }
    const startMs = performance.now();
    const totalAnimMs = Math.max(1200, speedMs * Math.max(2, fills.length));
    let raf = 0;
    const step = (nowMs: number) => {
      const next = Math.min(1, (nowMs - startMs) / totalAnimMs);
      setPlayRatio(next);
      if (next < 1) raf = window.requestAnimationFrame(step);
    };
    setPlayRatio(0);
    raf = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(raf);
  }, [playing, speedMs, fills.length, execution.id]);

  const scale = priceScale([
    ...fills.map((f) => f.price),
    ...guides.map((g) => g.price),
    ...drawings.flatMap((d) => [d.a.price, d.b.price]),
  ]);

  if (!scale || fills.length === 0) {
    return (
      <div className="h-[260px] rounded-lg bg-[var(--chart-bg)] border border-[var(--cx-line)] flex items-center justify-center text-xs text-[var(--cx-muted)]">
        No recorded prices available for this execution.
      </div>
    );
  }

  const left = 18;
  const right = 804;
  const top = 22;
  const bottom = 264;
  const plotW = right - left;
  const plotH = bottom - top;

  const y = (price: number) =>
    top + (plotH * (scale.hi - price)) / Math.max(1e-9, scale.hi - scale.lo);

  const entryFill = fills.find((f) => f.label.endsWith('entry')) ?? fills[0];
  const exitFill = [...fills].reverse().find((f) => f.label.endsWith('exit'));
  const entryTime = entryFill.time;
  const lastTime = exitFill ? Math.max(entryTime, exitFill.time) : fills[fills.length - 1].time;
  const tradeDuration = Math.max(1, lastTime - entryTime);

  // Frame 5 seconds before entry through entry, reductions, and close
  const preEntrySec = 5;
  const timeRangeStart = entryTime - preEntrySec;
  const tailPad = exitFill ? Math.max(2, Math.min(8, tradeDuration * 0.08)) : 8;
  const timeRangeEnd = Math.max(entryTime + 5, lastTime + tailPad);

  const x = (time: number) =>
    left + (plotW * (time - timeRangeStart)) / Math.max(1, timeRangeEnd - timeRangeStart);

  const points = fills.map((fill) => ({
    fill,
    px: x(fill.time),
    py: y(fill.price),
  }));

  const preEntryX = x(timeRangeStart);
  const entryX = x(entryTime);
  const entryY = y(entryFill.price);
  const exitX = exitFill ? x(exitFill.time) : null;
  const playheadTime = playing
    ? timeRangeStart + (timeRangeEnd - timeRangeStart) * playRatio
    : null;
  const playheadX = playheadTime !== null ? x(playheadTime) : null;

  const activeFill = fills.find((f) => f.index === cursor) ?? (isExited ? fills[fills.length - 1] : fills[0]);
  const linePoints = points.map((p) => `${p.px.toFixed(1)},${p.py.toFixed(1)}`).join(' ');
  const areaPath =
    points.length > 1
      ? `M ${points[0].px.toFixed(1)} ${points[0].py.toFixed(1)} ` +
        points
          .slice(1)
          .map((p) => `L ${p.px.toFixed(1)} ${p.py.toFixed(1)}`)
          .join(' ') +
        ` L ${points[points.length - 1].px.toFixed(1)} ${bottom} L ${points[0].px.toFixed(1)} ${bottom} Z`
      : '';

  const visibleGuides = layoutNonOverlappingLabels(
    guides
      .filter((g) => g.price >= scale.lo && g.price <= scale.hi)
      .map((g) => ({ ...g, rawY: y(g.price) })),
    15,
    top + 6,
    bottom - 6
  );

  const targetGuide = visibleGuides.find((g) => g.id === 'target');
  const entryGuide = visibleGuides.find((g) => g.id === 'entry');
  const stopGuide = visibleGuides.find((g) => g.id === 'stop');

  const pointerToChartPoint = (e: React.PointerEvent<SVGSVGElement>): ChartPoint | null => {
    const rect = e.currentTarget.getBoundingClientRect();
    const svgX = ((e.clientX - rect.left) / rect.width) * 920;
    const svgY = ((e.clientY - rect.top) / rect.height) * 304;
    if (svgX < left || svgX > right || svgY < top || svgY > bottom) return null;
    const tAtCursor =
      timeRangeStart + ((svgX - left) / plotW) * Math.max(1, timeRangeEnd - timeRangeStart);
    const pAtCursor = scale.hi - ((svgY - top) / plotH) * (scale.hi - scale.lo);
    return { time: tAtCursor, price: pAtCursor };
  };

  return (
    <svg
      viewBox="0 0 920 304"
      className={`w-full h-auto block select-none ${tool !== 'cursor' ? 'cursor-crosshair' : ''}`}
      role="img"
      aria-label={`${execution.market} trade replay from 5 seconds before entry through close`}
      onPointerLeave={() => {
        setHoverPt(null);
        onHoverPoint(null);
      }}
      onPointerMove={(e) => {
        const pt = pointerToChartPoint(e);
        setHoverPt(pt);
        onHoverPoint(pt);
      }}
      onPointerDown={(e) => {
        if (tool === 'cursor') return;
        const pt = pointerToChartPoint(e);
        if (pt) onPlacePoint(pt);
      }}
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--cx-text)" stopOpacity="0.18" />
          <stop offset="100%" stopColor="var(--cx-text)" stopOpacity="0" />
        </linearGradient>
        <clipPath id={clipId}>
          <rect x={left} y={top} width={plotW} height={plotH} />
        </clipPath>
      </defs>

      <rect x={left - 4} y={top - 6} width={plotW + 106} height={bottom - top + 12} rx="8" fill="var(--chart-bg)" />

      {/* Plan Target, Stop, Pre-entry (-5s), & Holding Window Bands */}
      <g clipPath={`url(#${clipId})`}>
        {plan && entryGuide && targetGuide && (
          <rect
            x={left}
            width={plotW}
            y={Math.min(y(entryGuide.price), y(targetGuide.price))}
            height={Math.abs(y(entryGuide.price) - y(targetGuide.price))}
            fill="var(--fin-up)"
            fillOpacity="0.055"
          />
        )}
        {plan && entryGuide && stopGuide && (
          <rect
            x={left}
            width={plotW}
            y={Math.min(y(entryGuide.price), y(stopGuide.price))}
            height={Math.abs(y(entryGuide.price) - y(stopGuide.price))}
            fill="var(--fin-down)"
            fillOpacity="0.055"
          />
        )}
        {plan?.entryMin && plan?.entryMax && (
          <rect
            x={left}
            width={plotW}
            y={Math.min(y(plan.entryMin), y(plan.entryMax))}
            height={Math.max(2, Math.abs(y(plan.entryMin) - y(plan.entryMax)))}
            fill="var(--cx-text)"
            fillOpacity="0.07"
          />
        )}

        {/* -5s Pre-entry lead-in band & Active Position duration band */}
        <rect
          x={preEntryX}
          width={Math.max(1, entryX - preEntryX)}
          y={top}
          height={plotH}
          fill="var(--cx-text)"
          fillOpacity="0.025"
        />
        {exitX !== null && exitX > entryX && (
          <rect
            x={entryX}
            width={exitX - entryX}
            y={top}
            height={plotH}
            fill={typeof execution.pnl === 'number' && execution.pnl < 0 ? 'var(--fin-down)' : 'var(--fin-up)'}
            fillOpacity="0.04"
          />
        )}
      </g>

      {/* Hairline Grid & Right Price Axis */}
      {[0, 0.25, 0.5, 0.75, 1].map((fraction) => {
        const price = scale.hi - (scale.hi - scale.lo) * fraction;
        const py = y(price);
        return (
          <g key={fraction}>
            <line x1={left} x2={right} y1={py} y2={py} stroke="var(--cx-line)" strokeWidth="1" />
            <text
              x={right + 10}
              y={py + 3.5}
              textAnchor="start"
              fill="var(--cx-dim)"
              fontSize="10"
              className="cx-m"
            >
              {fmtPrice(price)}
            </text>
          </g>
        );
      })}

      {/* Planned Level Guides */}
      {visibleGuides.map((g) => (
        <g key={g.id}>
          <line
            x1={left}
            x2={right}
            y1={g.rawY}
            y2={g.rawY}
            stroke={g.stroke}
            strokeOpacity="0.65"
            strokeWidth="1.15"
            strokeDasharray={g.dash}
          />
          <text
            x={right + 10}
            y={g.labelY + 3.5}
            textAnchor="start"
            fill={g.stroke}
            fontSize="9.5"
            fontWeight="700"
            className="cx-m"
          >
            {g.label} {fmtPrice(g.price)}
          </text>
        </g>
      ))}

      {/* Trajectory Line / Area + 5s Pre-Entry Lead-in */}
      <g clipPath={`url(#${clipId})`}>
        {/* Pre-entry (-5s -> Entry) reference line */}
        <line
          x1={preEntryX}
          x2={entryX}
          y1={entryY}
          y2={entryY}
          stroke="var(--cx-subtle)"
          strokeOpacity="0.6"
          strokeWidth="1.4"
          strokeDasharray="4 4"
        />
        <text
          x={preEntryX + 6}
          y={Math.max(top + 13, entryY - 8)}
          fill="var(--cx-muted)"
          fontSize="9.5"
          className="cx-m"
        >
          −5s pre-entry · {formatTimeHMS(timeRangeStart)}
        </text>

        {chartMode === 'area' && areaPath && <path d={areaPath} fill={`url(#${gradId})`} />}
        {points.length > 1 ? (
          <>
            <polyline
              points={linePoints}
              fill="none"
              stroke="var(--cx-text)"
              strokeOpacity="0.92"
              strokeWidth="2.1"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            {isEntered && isExited && typeof execution.pnl === 'number' && (
              <text
                x={(points[0].px + points[points.length - 1].px) / 2}
                y={(points[0].py + points[points.length - 1].py) / 2 - 10}
                textAnchor="middle"
                fill={execution.pnl >= 0 ? 'var(--fin-up)' : 'var(--fin-down)'}
                fontSize="11"
                fontWeight="700"
                className="cx-m"
              >
                {formatMoneySigned(execution.pnl)}
              </text>
            )}
          </>
        ) : (
          <line
            x1={entryX}
            x2={right}
            y1={entryY}
            y2={entryY}
            stroke="var(--cx-text)"
            strokeOpacity="0.45"
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />
        )}

        {playheadX !== null && (
          <line
            x1={playheadX}
            x2={playheadX}
            y1={top}
            y2={bottom}
            stroke="var(--cx-text)"
            strokeOpacity="0.7"
            strokeWidth="1.5"
          />
        )}

        {renderDrawingsLayer({
          drawings,
          drawStart,
          hoverPoint: hoverPt,
          tool,
          left,
          right,
          x,
          y,
        })}

        {hoverPt && (
          <g pointerEvents="none">
            <line
              x1={x(hoverPt.time)}
              x2={x(hoverPt.time)}
              y1={top}
              y2={bottom}
              stroke="var(--cx-subtle)"
              strokeOpacity="0.3"
              strokeDasharray="3 3"
            />
            <line
              x1={left}
              x2={right}
              y1={y(hoverPt.price)}
              y2={y(hoverPt.price)}
              stroke="var(--cx-subtle)"
              strokeOpacity="0.25"
              strokeDasharray="3 3"
            />
          </g>
        )}
      </g>

      {/* Right-Rail Active Step Mark Price Badge */}
      {activeFill && (
        <g pointerEvents="none">
          <line
            x1={left}
            x2={right}
            y1={y(activeFill.price)}
            y2={y(activeFill.price)}
            stroke="var(--cx-text)"
            strokeOpacity="0.35"
            strokeDasharray="2 3"
          />
          <rect
            x={right + 6}
            y={Math.max(top, Math.min(bottom - 16, y(activeFill.price) - 8))}
            width="80"
            height="16"
            rx="3"
            fill="var(--cx-text)"
          />
          <text
            x={right + 11}
            y={Math.max(top, Math.min(bottom - 16, y(activeFill.price) - 8)) + 11.5}
            fill="var(--bg)"
            fontSize="9.5"
            fontWeight="700"
            className="cx-m"
          >
            {fmtPrice(activeFill.price)}
          </text>
        </g>
      )}

      {/* Recorded Fill Nodes */}
      {points.map(({ fill, px, py }) => {
        const active = fill.index === cursor;
        const isEntry = fill.label.endsWith('entry');
        const isExit = fill.label.endsWith('exit');
        const isLong = execution.side === 'long';
        const arrowUp = (isEntry && isLong) || (!isEntry && !isLong);
        const markerColor = isEntry
          ? isLong
            ? 'var(--fin-up)'
            : 'var(--fin-down)'
          : isExit && typeof execution.pnl === 'number'
            ? execution.pnl >= 0
              ? 'var(--fin-up)'
              : 'var(--fin-down)'
            : 'var(--cx-text)';
        const roleWord = isEntry
          ? isLong
            ? 'BUY'
            : 'SELL'
          : isExit
            ? execution.exitEvidence === 'stop'
              ? 'STOP'
              : execution.exitEvidence === 'target'
                ? 'TARGET'
                : 'EXIT'
            : 'REDUCE';
        const triPts = arrowUp
          ? `${px},${py - 7} ${px - 6},${py + 5} ${px + 6},${py + 5}`
          : `${px},${py + 7} ${px - 6},${py - 5} ${px + 6},${py - 5}`;
        const labelY = arrowUp
          ? Math.min(bottom - 10, py + 22)
          : Math.max(top + 14, py - 15);

        return (
          <g
            key={fill.index}
            className="cursor-pointer"
            onPointerDown={(e) => {
              if (tool === 'cursor') e.stopPropagation();
            }}
            onClick={() => {
              if (tool === 'cursor') onSelect(fill.index);
            }}
          >
            <line
              x1={px}
              x2={px}
              y1={py}
              y2={bottom}
              stroke={markerColor}
              strokeOpacity={active ? 0.5 : 0.2}
              strokeDasharray="2 3"
            />
            {active && (
              <circle
                cx={px}
                cy={py}
                r={15}
                fill={markerColor}
                fillOpacity="0.16"
                stroke={markerColor}
                strokeOpacity="0.52"
                strokeWidth="1.25"
              />
            )}
            <polygon
              points={triPts}
              fill={markerColor}
              stroke="var(--chart-bg)"
              strokeWidth="1.2"
            />
            <text
              x={Math.max(left + 50, Math.min(right - 50, px))}
              y={labelY}
              textAnchor="middle"
              fill={active ? markerColor : 'var(--cx-subtle)'}
              fontSize="10.5"
              fontWeight={active ? '700' : '600'}
              className="cx-m"
            >
              {roleWord} ${fmtPrice(fill.price)}
            </text>
            <text
              x={px}
              y={bottom + 18}
              textAnchor="middle"
              fill="var(--cx-dim)"
              fontSize="10"
              className="cx-m"
            >
              {formatTimeHMS(fill.time)}
            </text>
            <title>
              {fill.label} · {formatTimeShort(fill.time)} · ${fmtPrice(fill.price)}
            </title>
          </g>
        );
      })}

      {/* Bottom Time Axis (−5s Pre-entry marker + axis baseline) */}
      {entryX - preEntryX >= 95 && (
        <text
          x={preEntryX}
          y={bottom + 18}
          textAnchor="start"
          fill="var(--cx-dim)"
          fontSize="10"
          className="cx-m"
        >
          −5s ({formatTimeHMS(timeRangeStart)})
        </text>
      )}
      <line x1={left} x2={right} y1={bottom} y2={bottom} stroke="var(--cx-line)" strokeWidth="1" />
    </svg>
  );
}
