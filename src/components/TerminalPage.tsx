import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Star,
  SlidersHorizontal,
  Undo2,
  Trash2,
  Eye,
  EyeOff,
  PanelRightClose,
  PanelRightOpen,
  Search,
} from 'lucide-react';
import type { Paper } from '../paper';
import type { Execution, Plan, Rules } from '../engine';
import type { TradeAction } from '../account-transactions';
import { useLivePrices } from '../live-prices';
import { freshQuote, positionValue, valuation } from '../valuation';
import { assessment } from '../paper';
import { planState } from '../commit-model';
import { sma, ema, fib, change, sizing } from '../pro-chart-model';
import type { Drawing, ChartPoint } from '../pro-chart-model';
import { validColor } from '../appearance-model';
import { spotStats, spotChange, spotSpread, filterMarkets } from '../market-ribbon-model';
import { apiPost } from '../api';
import { VelocityReadiness } from '../velocity-readiness';

const MARKETS = [
  { id: 'SOL-PERP', symbol: 'SOL / USD', name: 'Solana Spot Reference' },
  { id: 'BTC-PERP', symbol: 'BTC / USD', name: 'Bitcoin Spot Reference' },
  { id: 'ETH-PERP', symbol: 'ETH / USD', name: 'Ethereum Spot Reference' },
];
const INTERVALS = ['1m', '5m', '15m', '1h', '6h', '1D'] as const;

type Candle = { time: number; open: number; high: number; low: number; close: number; volume: number };
type Snapshot = {
  market: string;
  product: string;
  interval: string;
  source: string;
  candles: Candle[];
  ticker: { price: number; time: string } | null;
  observedAt: string;
};
type DepthRow = { price: number; size: number; total: number };
type Depth = { market: string; observedAt: string; bids: DepthRow[]; asks: DepthRow[] };

const money = (n: number | null) =>
  n === null ? '—' : n.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const numFmt = (n: number | undefined, dp = 2) =>
  n === undefined || !Number.isFinite(n)
    ? '—'
    : n.toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp });
const compactFmt = (n: number | undefined) =>
  n === undefined || !Number.isFinite(n)
    ? '—'
    : n.toLocaleString('en-US', { notation: 'compact', maximumFractionDigits: 2 });

export function TerminalPage({
  book,
  plans,
  executions,
  rules,
  guardVersion,
  recovery,
  onAction,
  onRecommit,
  onNewPlan,
  preferredPlan,
  initialMarket,
  onLantern,
  onReplay,
}: {
  book: Paper;
  plans: Plan[];
  executions: Execution[];
  rules: Rules;
  guardVersion: number;
  recovery: boolean;
  onAction: (action: TradeAction) => Promise<void>;
  onRecommit: (p: Plan) => Promise<string>;
  onNewPlan: () => void;
  preferredPlan: string;
  initialMarket?: string;
  onLantern: () => void;
  onReplay: () => void;
}) {
  const live = useLivePrices();
  const [market, setMarket] = useState(initialMarket || 'SOL-PERP');
  const [interval, setIntervalState] = useState<(typeof INTERVALS)[number]>('15m');
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [chartBusy, setChartBusy] = useState(true);
  const [chartError, setChartError] = useState('');
  const [chartRev, setChartRev] = useState(0);
  const [zoom, setZoom] = useState(60);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [chartType, setChartType] = useState<'candles' | 'line' | 'area'>('candles');
  const [tool, setTool] = useState<'cursor' | Drawing['kind']>('cursor');
  const [drawStart, setDrawStart] = useState<ChartPoint | null>(null);
  const [drawings, setDrawings] = useState<Record<string, Drawing[]>>({});
  const [indicator, setIndicator] = useState<'none' | 'sma' | 'ema'>('none');
  const [hideDrawings, setHideDrawings] = useState(false);
  const [crossPrice, setCrossPrice] = useState<number | null>(null);
  const [snapOhlc, setSnapOhlc] = useState(false);
  const [showColorMenu, setShowColorMenu] = useState(false);

  const [colors, setColors] = useState<Record<string, string>>(() => {
    try {
      const v = JSON.parse(localStorage.getItem('ledger-chart-colors') || '{}');
      return Object.fromEntries(
        Object.entries(v).filter(([k, x]) => ['bull', 'bear', 'background', 'grid', 'wick', 'volume'].includes(k) && validColor(x))
      ) as Record<string, string>;
    } catch {
      return {};
    }
  });

  // Market selector state
  const [selectorOpen, setSelectorOpen] = useState(false);
  const [marketQuery, setMarketQuery] = useState('');
  const [onlyFavs, setOnlyFavs] = useState(false);
  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('ledger-favorites') || '["SOL-PERP"]');
      return Array.isArray(saved) ? saved : ['SOL-PERP'];
    } catch {
      return ['SOL-PERP'];
    }
  });
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  // Collapsible side panels
  const [showDepth, setShowDepth] = useState(true);
  const [bookTab, setBookTab] = useState<'depth' | 'trades'>('depth');
  const [depthSide, setDepthSide] = useState<'both' | 'bids' | 'asks'>('both');
  const [depthData, setDepthData] = useState<Depth | null>(null);
  const [depthError, setDepthError] = useState('');

  // Execution ticket state
  const committedSimPlans = plans.filter(
    (p) => (p.platform === 'simulation' || (!p.platform && p.accountId === 'preview')) && planState(p, plans, executions, book.positions) === 'committed'
  );
  const usedPlans = plans.filter(
    (p) => (p.platform === 'simulation' || (!p.platform && p.accountId === 'preview')) && !p.draft && planState(p, plans, executions, book.positions) !== 'committed'
  );
  const [selectedPlanId, setSelectedPlanId] = useState(preferredPlan || committedSimPlans[0]?.id || '');
  const activePlan = committedSimPlans.find((p) => p.id === selectedPlanId) ?? committedSimPlans[0];

  const [entryPrice, setEntryPrice] = useState('');
  const [ackWarnings, setAckWarnings] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ticketMsg, setTicketMsg] = useState('');
  const [reuseId, setReuseId] = useState('');
  const [dockTab, setDockTab] = useState<'positions' | 'history' | 'assets' | 'devnet'>('positions');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [reductions, setReductions] = useState<Record<string, { price?: string; quantity?: string }>>({});

  // Standalone calculator
  const [calc, setCalc] = useState({
    entry: '150',
    stop: '147',
    target: '159',
    quantity: '1',
    leverage: '3',
    side: 'long' as 'long' | 'short',
  });

  useEffect(() => {
    if (preferredPlan) setSelectedPlanId(preferredPlan);
  }, [preferredPlan]);

  // Load candles
  useEffect(() => {
    let alive = true;
    let pending = false;
    setSnapshot(null);
    setHoverIdx(null);
    setChartError('');
    setChartBusy(true);
    async function load() {
      if (pending) return;
      pending = true;
      try {
        const res = await apiPost('/api/market/candles', { market, interval });
        if (alive) {
          setSnapshot(res);
          setChartError('');
        }
      } catch (e) {
        if (alive) setChartError(e instanceof Error ? e.message : String(e));
      } finally {
        pending = false;
        if (alive) setChartBusy(false);
      }
    }
    void load();
    const timer = window.setInterval(() => void load(), 45000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [market, interval, chartRev]);

  // Load depth
  useEffect(() => {
    let alive = true;
    let pending = false;
    setDepthData(null);
    setDepthError('');
    async function load() {
      if (pending || document.hidden) return;
      pending = true;
      try {
        const r = await apiPost('/api/market/depth', { market });
        if (alive) {
          setDepthData(r);
          setDepthError('');
        }
      } catch {
        if (alive) setDepthError('Spot depth unavailable');
      } finally {
        pending = false;
      }
    }
    void load();
    const timer = window.setInterval(load, 15000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [market]);

  const chartKey = `${market}:${interval}`;
  const marks = drawings[chartKey] ?? [];
  useEffect(() => {
    setDrawStart(null);
    setCrossPrice(null);
  }, [chartKey, tool]);

  const setColor = (k: string, val: string) => {
    setColors((old) => {
      const next = { ...old, [k]: val };
      try {
        localStorage.setItem('ledger-chart-colors', JSON.stringify(next));
      } catch {}
      return next;
    });
  };
  const applyColorPreset = (next: Record<string, string>) => {
    setColors(next);
    try {
      localStorage.setItem('ledger-chart-colors', JSON.stringify(next));
    } catch {}
  };

  const toggleFav = (id: string) => {
    setFavorites((old) => {
      const next = old.includes(id) ? old.filter((x) => x !== id) : [...old, id];
      try {
        localStorage.setItem('ledger-favorites', JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const q = freshQuote(live.quotes[market], live.now);
  const stats = q?.stats;
  const pct24 = q ? spotChange(q.price, stats?.open) : null;
  const currentBook = depthData?.market === market && live.now - Date.parse(depthData.observedAt) < 35000 ? depthData : null;
  const bestBid = currentBook?.bids[0]?.price ?? stats?.bid;
  const bestAsk = currentBook?.asks[0]?.price ?? stats?.ask;
  const spread = spotSpread(bestBid, bestAsk);
  const maxDepthTotal = Math.max(1, ...(currentBook ? [...currentBook.bids, ...currentBook.asks].map((r) => r.total) : []));

  // Chart calculations
  const allCandles = snapshot?.market === market && snapshot.interval === interval ? snapshot.candles : [];
  const rows = allCandles.slice(-zoom);
  const low = rows.length ? Math.min(...rows.map((c) => c.low)) : 0;
  const high = rows.length ? Math.max(...rows.map((c) => c.high)) : 1;
  const pad = Math.max((high - low) * 0.08, high * 0.0001);
  const minP = low - pad;
  const maxP = high + pad;
  const chartY = (v: number) => 16 + ((maxP - v) / Math.max(maxP - minP, 1e-9)) * 224;
  const stepX = 660 / Math.max(1, rows.length);
  const maxVol = Math.max(1, ...rows.map((c) => c.volume));
  const selectedCandle = rows[hoverIdx ?? rows.length - 1];
  const averages =
    indicator === 'ema'
      ? ema(allCandles.map((c) => c.close), 20).slice(-zoom)
      : sma(allCandles.map((c) => c.close), 20).slice(-zoom);

  const xAt = (t: number) => {
    const idx = rows.findIndex((c) => c.time === t);
    return idx < 0 ? null : (idx + 0.5) * stepX;
  };

  const pointerPoint = (e: React.PointerEvent<SVGSVGElement>) => {
    const matrix = e.currentTarget.getScreenCTM();
    if (!matrix || !rows.length) return null;
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse());
    if (pt.x < 0 || pt.x >= 660 || pt.y < 16 || pt.y > 240) return null;
    const idx = Math.min(rows.length - 1, Math.floor(pt.x / stepX));
    const c = rows[idx];
    const rawPrice = maxP - ((pt.y - 16) / 224) * (maxP - minP);
    const snapped = [c.open, c.high, c.low, c.close].reduce((a, b) =>
      Math.abs(a - rawPrice) < Math.abs(b - rawPrice) ? a : b
    );
    return { i: idx, price: snapOhlc ? snapped : rawPrice, time: c.time };
  };

  const placeDrawing = (e: React.PointerEvent<SVGSVGElement>) => {
    const p = pointerPoint(e);
    if (!p || tool === 'cursor') return;
    if (tool === 'horizontal') {
      setDrawings((old) => ({ ...old, [chartKey]: [...marks, { kind: 'horizontal', a: p, b: p }] }));
      return;
    }
    if (!drawStart) {
      setDrawStart(p);
      return;
    }
    setDrawings((old) => ({ ...old, [chartKey]: [...marks, { kind: tool, a: drawStart, b: p }] }));
    setDrawStart(null);
  };

  // Overlay levels from active plan + open positions in this market
  const openPositions = book.positions.filter((p) => p.status === 'open');
  const overlayLevels = [
    ...(activePlan && activePlan.market === market
      ? [
          { price: activePlan.entry, label: 'Plan Entry' },
          { price: activePlan.stop, label: 'Plan Stop' },
          { price: activePlan.target, label: 'Plan Target' },
        ]
      : []),
    ...openPositions
      .filter((p) => p.plan.market === market)
      .map((p) => ({ price: p.entry, label: `Pos ${p.plan.side.toUpperCase()}` })),
  ];

  const v = valuation(book, live.quotes, live.now);
  const nowIso = () => new Date().toISOString();
  const planGuard =
    activePlan && market === activePlan.market
      ? assessment(
          book,
          rules,
          {
            ...activePlan,
            entry: Number(entryPrice) > 0 ? Number(entryPrice) : activePlan.entry,
          },
          nowIso(),
          ackWarnings
        )
      : null;

  const ticketMetrics =
    activePlan && Number(entryPrice) > 0
      ? sizing(Number(entryPrice), activePlan.stop, activePlan.target, activePlan.size, activePlan.leverage, activePlan.side)
      : activePlan
        ? sizing(activePlan.entry, activePlan.stop, activePlan.target, activePlan.size, activePlan.leverage, activePlan.side)
        : null;

  const calcEstimate = sizing(
    Number(calc.entry),
    Number(calc.stop),
    Number(calc.target),
    Number(calc.quantity),
    Number(calc.leverage),
    calc.side
  );

  const runAction = async (fn: () => Promise<void>, successText: string) => {
    setBusy(true);
    setTicketMsg('');
    try {
      await fn();
      setTicketMsg(successText);
    } catch (e) {
      setTicketMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="ledger-terminal space-y-4">
      {/* Top Searchable Market Ribbon */}
      <section className="border border-[var(--border)] bg-[var(--bg-elevated)] px-4 py-3 flex flex-wrap items-center justify-between gap-4 relative">
        <div className="flex items-center gap-4">
          <div className="relative">
            <button
              ref={triggerRef}
              type="button"
              onClick={() => setSelectorOpen((o) => !o)}
              aria-expanded={selectorOpen}
              className="flex items-center gap-2.5 px-3 py-1.5 border border-[var(--border-strong)] bg-[var(--bg)] hover:border-[var(--fg)] transition-colors cursor-pointer"
            >
              <span className="font-semibold text-sm">{market}</span>
              <span className="text-[11px] font-mono text-[var(--muted)]">SPOT REF</span>
              <ChevronDown className="w-3.5 h-3.5 text-[var(--muted)]" />
            </button>

            {selectorOpen && (
              <div className="absolute left-0 top-full mt-1 z-40 w-80 max-w-[calc(100vw-66px)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-3 shadow-lg">
                <div className="flex items-center gap-2 border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5">
                  <Search className="w-3.5 h-3.5 text-[var(--muted)]" />
                  <input
                    type="text"
                    value={marketQuery}
                    onChange={(e) => setMarketQuery(e.target.value)}
                    placeholder="Filter markets…"
                    className="w-full bg-transparent text-xs focus:outline-none"
                  />
                </div>
                <div className="flex gap-1 mt-2">
                  <button
                    type="button"
                    onClick={() => setOnlyFavs(false)}
                    className={`flex-1 py-1 text-[11px] border cursor-pointer ${
                      !onlyFavs ? 'border-[var(--fg)] bg-[var(--bg-muted)] font-medium' : 'border-[var(--border)] text-[var(--muted)]'
                    }`}
                  >
                    All markets
                  </button>
                  <button
                    type="button"
                    onClick={() => setOnlyFavs(true)}
                    className={`flex-1 py-1 text-[11px] border cursor-pointer ${
                      onlyFavs ? 'border-[var(--fg)] bg-[var(--bg-muted)] font-medium' : 'border-[var(--border)] text-[var(--muted)]'
                    }`}
                  >
                    Favorites
                  </button>
                </div>
                <div className="mt-2 divide-y divide-[var(--border)]">
                  {filterMarkets(MARKETS, marketQuery, favorites, onlyFavs).map((m) => {
                    const mq = freshQuote(live.quotes[m.id], live.now);
                    const md = mq ? spotChange(mq.price, mq.stats?.open) : null;
                    const fav = favorites.includes(m.id);
                    return (
                      <div key={m.id} className="flex items-center gap-2 py-2">
                        <button
                          type="button"
                          onClick={() => toggleFav(m.id)}
                          aria-label={`Toggle favorite ${m.id}`}
                          className="p-1 text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
                        >
                          <Star className="w-3.5 h-3.5" fill={fav ? 'currentColor' : 'none'} />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMarket(m.id);
                            setSelectorOpen(false);
                            triggerRef.current?.focus();
                          }}
                          className="flex-1 flex items-center justify-between text-left text-xs cursor-pointer"
                        >
                          <div>
                            <div className="font-semibold">{m.id}</div>
                            <div className="text-[10px] text-[var(--muted)]">{m.name}</div>
                          </div>
                          <div className="text-right font-mono">
                            <div>{mq ? `$${numFmt(mq.price)}` : '—'}</div>
                            <div className={md === null ? 'text-[var(--muted)]' : md >= 0 ? 'text-[var(--fin-up)]' : 'text-[var(--fin-down)]'}>
                              {md === null ? '—' : `${md >= 0 ? '+' : ''}${md.toFixed(2)}%`}
                            </div>
                          </div>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="font-mono">
            <div className="text-lg font-semibold leading-none">{q ? `$${numFmt(q.price)}` : '—'}</div>
            <div
              className={`text-[11px] mt-1 ${
                pct24 === null ? 'text-[var(--muted)]' : pct24 >= 0 ? 'text-[var(--fin-up)]' : 'text-[var(--fin-down)]'
              }`}
            >
              {pct24 === null ? '24h change pending' : `${pct24 >= 0 ? '+' : ''}${pct24.toFixed(2)}% · 24h`}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 font-mono text-xs">
          {[
            ['24h High', numFmt(stats?.high)],
            ['24h Low', numFmt(stats?.low)],
            ['24h Vol', compactFmt(stats?.volume)],
            ['Best Bid', numFmt(bestBid)],
            ['Best Ask', numFmt(bestAsk)],
            ['Spread', spread !== null ? `${spread.toFixed(3)}%` : '—'],
          ].map(([k, val]) => (
            <div key={k}>
              <div className="text-[10px] font-sans text-[var(--muted)]">{k}</div>
              <div className="font-medium">{val}</div>
            </div>
          ))}
        </div>

        <div className="flex items-center gap-2 text-[11px] font-mono text-[var(--muted)]">
          <span>{q ? 'Live Spot Feed' : live.status}</span>
          <button
            type="button"
            onClick={() => setShowDepth((s) => !s)}
            className="p-1.5 border border-[var(--border)] bg-[var(--bg)] text-[var(--fg)] cursor-pointer"
            title={showDepth ? 'Collapse order book' : 'Expand order book'}
          >
            {showDepth ? <PanelRightClose className="w-3.5 h-3.5" /> : <PanelRightOpen className="w-3.5 h-3.5" />}
          </button>
        </div>
      </section>

      {/* Main Cockpit Grid */}
      <div className="ledger-terminal-grid grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Chart Workspace */}
        <section className={`${showDepth ? 'xl:col-span-6' : 'xl:col-span-8'} border border-[var(--border)] bg-[var(--bg-elevated)]`}>
          {/* Chart Toolbar */}
          <div className="border-b border-[var(--border)] px-3 py-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1">
              {INTERVALS.map((iv) => (
                <button
                  key={iv}
                  type="button"
                  onClick={() => setIntervalState(iv)}
                  className={`px-2 py-1 text-[11px] font-mono cursor-pointer ${
                    interval === iv
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                      : 'text-[var(--muted)] hover:text-[var(--fg)]'
                  }`}
                >
                  {iv}
                </button>
              ))}
              <span className="w-px h-4 bg-[var(--border)] mx-1" />
              {(['candles', 'line', 'area'] as const).map((ct) => (
                <button
                  key={ct}
                  type="button"
                  onClick={() => setChartType(ct)}
                  className={`px-2 py-1 text-[11px] capitalize cursor-pointer ${
                    chartType === ct ? 'bg-[var(--bg-muted)] text-[var(--fg)] font-medium border border-[var(--border)]' : 'text-[var(--muted)]'
                  }`}
                >
                  {ct}
                </button>
              ))}
              <span className="w-px h-4 bg-[var(--border)] mx-1" />
              {(['none', 'sma', 'ema'] as const).map((ind) => (
                <button
                  key={ind}
                  type="button"
                  onClick={() => setIndicator(ind)}
                  className={`px-2 py-1 text-[11px] font-mono uppercase cursor-pointer ${
                    indicator === ind ? 'bg-[var(--bg-muted)] text-[var(--fg)] font-medium border border-[var(--border)]' : 'text-[var(--muted)]'
                  }`}
                >
                  {ind === 'none' ? 'No MA' : `${ind}20`}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <label className="flex items-center gap-1.5 text-[11px] font-mono text-[var(--muted)]">
                Zoom
                <input
                  type="range"
                  min={20}
                  max={120}
                  step={10}
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                  className="w-16 accent-[var(--fg)]"
                />
              </label>
              <button
                type="button"
                onClick={() => setShowColorMenu((s) => !s)}
                className="p-1.5 border border-[var(--border)] text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
                title="Customize chart colors"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setChartRev((r) => r + 1)}
                className="px-2 py-1 text-[11px] font-mono border border-[var(--border)] text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
              >
                Refresh
              </button>
            </div>
          </div>

          {/* Drawing Tools Strip */}
          <div className="border-b border-[var(--border)] px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 bg-[var(--bg)] text-[11px]">
            <div className="flex flex-wrap items-center gap-1">
              {([
                ['cursor', 'Cursor'],
                ['horizontal', 'H-Line'],
                ['trend', 'Trend'],
                ['fib', 'Fib'],
                ['measure', 'Measure %'],
              ] as const).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setTool(k)}
                  className={`px-2 py-1 border cursor-pointer ${
                    tool === k
                      ? 'border-[var(--fg)] bg-[var(--bg-elevated)] text-[var(--fg)] font-medium'
                      : 'border-transparent text-[var(--muted)] hover:text-[var(--fg)]'
                  }`}
                >
                  {label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setSnapOhlc((s) => !s)}
                className={`px-2 py-1 border cursor-pointer ${
                  snapOhlc ? 'border-[var(--fg)] text-[var(--fg)]' : 'border-transparent text-[var(--muted)]'
                }`}
              >
                Snap OHLC
              </button>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setHideDrawings((h) => !h)}
                className="p-1 text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
                title={hideDrawings ? 'Show drawings' : 'Hide drawings'}
              >
                {hideDrawings ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                disabled={!marks.length}
                onClick={() =>
                  setDrawings((old) => ({ ...old, [chartKey]: marks.slice(0, -1) }))
                }
                className="p-1 text-[var(--muted)] hover:text-[var(--fg)] disabled:opacity-30 cursor-pointer"
                title="Undo drawing"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={!marks.length}
                onClick={() => setDrawings((old) => ({ ...old, [chartKey]: [] }))}
                className="p-1 text-[var(--muted)] hover:text-[var(--fg)] disabled:opacity-30 cursor-pointer"
                title="Clear drawings"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {showColorMenu && (
            <div className="border-b border-[var(--border)] bg-[var(--bg-muted)] p-3 text-xs space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium">Independent Chart Palette</span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => applyColorPreset({})}
                    className="px-2 py-1 border border-[var(--border)] bg-[var(--bg-elevated)] cursor-pointer"
                  >
                    Default
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      applyColorPreset({
                        bull: '#e4e4e7',
                        bear: '#52525b',
                        wick: '#a1a1aa',
                        volume: '#71717a',
                      })
                    }
                    className="px-2 py-1 border border-[var(--border)] bg-[var(--bg-elevated)] cursor-pointer"
                  >
                    Monochrome
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {(['bull', 'bear', 'background', 'grid', 'wick', 'volume'] as const).map((k) => (
                  <label key={k} className="flex items-center gap-1.5 capitalize">
                    <input
                      type="color"
                      value={colors[k] || '#888888'}
                      onChange={(e) => setColor(k, e.target.value)}
                      className="w-6 h-6 border border-[var(--border)] bg-transparent cursor-pointer"
                    />
                    <span className="text-[11px]">{k}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* OHLC Hover Strip */}
          {selectedCandle && (
            <div className="px-3 py-1.5 border-b border-[var(--border)] flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] text-[var(--muted)]">
              <span>O <strong className="text-[var(--fg)]">{numFmt(selectedCandle.open)}</strong></span>
              <span>H <strong className="text-[var(--fg)]">{numFmt(selectedCandle.high)}</strong></span>
              <span>L <strong className="text-[var(--fg)]">{numFmt(selectedCandle.low)}</strong></span>
              <span>C <strong className="text-[var(--fg)]">{numFmt(selectedCandle.close)}</strong></span>
              <span>V <strong className="text-[var(--fg)]">{compactFmt(selectedCandle.volume)}</strong></span>
            </div>
          )}

          {/* Main SVG Chart Viewport */}
          <div className="p-3">
            {chartBusy && !snapshot ? (
              <div className="h-[340px] border border-[var(--border)] bg-[var(--bg)] flex items-center justify-center text-xs font-mono text-[var(--muted)]">
                Loading Coinbase spot candles…
              </div>
            ) : chartError && !snapshot ? (
              <div className="h-[340px] border border-[var(--border)] bg-[var(--bg)] flex flex-col items-center justify-center p-4 text-center">
                <p className="text-xs text-[var(--fin-down)]">{chartError}</p>
                <button
                  type="button"
                  onClick={() => setChartRev((r) => r + 1)}
                  className="mt-3 px-3 py-1.5 text-xs border border-[var(--border)] cursor-pointer"
                >
                  Retry feed
                </button>
              </div>
            ) : rows.length > 0 ? (
              <svg
                viewBox="0 0 760 320"
                className="w-full h-[340px] select-none"
                role="img"
                aria-label={`${snapshot?.product ?? market} spot chart`}
                onPointerLeave={() => {
                  setHoverIdx(null);
                  setCrossPrice(null);
                }}
                onPointerMove={(e) => {
                  const p = pointerPoint(e);
                  if (p) {
                    setHoverIdx(p.i);
                    setCrossPrice(p.price);
                  } else {
                    setHoverIdx(null);
                    setCrossPrice(null);
                  }
                }}
                onPointerDown={placeDrawing}
              >
                <rect width="760" height="320" fill={colors.background ?? 'var(--chart-bg)'} />
                {[0, 1, 2, 3, 4].map((i) => {
                  const p = maxP - ((maxP - minP) * i) / 4;
                  const py = chartY(p);
                  return (
                    <g key={i}>
                      <line x1="0" x2="660" y1={py} y2={py} stroke={colors.grid ?? 'var(--border)'} strokeWidth="1" />
                      <text x="668" y={py + 4} fill="var(--muted)" fontSize="10" fontFamily="JetBrains Mono">
                        {numFmt(p)}
                      </text>
                    </g>
                  );
                })}

                {chartType !== 'candles' && (
                  <>
                    <path
                      d={
                        rows.map((c, i) => `${i ? 'L' : 'M'}${(i + 0.5) * stepX} ${chartY(c.close)}`).join(' ') +
                        (chartType === 'area' ? ` L${(rows.length - 0.5) * stepX} 240 L${stepX * 0.5} 240 Z` : '')
                      }
                      fill={chartType === 'area' ? 'var(--chart-area)' : 'none'}
                    />
                    <polyline
                      points={rows.map((c, i) => `${(i + 0.5) * stepX},${chartY(c.close)}`).join(' ')}
                      fill="none"
                      stroke={colors.bull ?? 'var(--chart-bull)'}
                      strokeWidth="1.75"
                    />
                  </>
                )}

                {rows.map((c, i) => {
                  const cx = (i + 0.5) * stepX;
                  const col = c.close >= c.open ? colors.bull ?? 'var(--chart-bull)' : colors.bear ?? 'var(--chart-bear)';
                  return (
                    <g key={c.time}>
                      {chartType === 'candles' && (
                        <>
                          <line x1={cx} x2={cx} y1={chartY(c.high)} y2={chartY(c.low)} stroke={colors.wick ?? col} strokeWidth="1" />
                          <rect
                            x={cx - stepX * 0.32}
                            width={Math.max(1.5, stepX * 0.64)}
                            y={Math.min(chartY(c.open), chartY(c.close))}
                            height={Math.max(1.5, Math.abs(chartY(c.open) - chartY(c.close)))}
                            fill={col}
                          />
                        </>
                      )}
                      <rect
                        x={cx - stepX * 0.32}
                        width={Math.max(1.5, stepX * 0.64)}
                        y={292 - (c.volume / maxVol) * 38}
                        height={(c.volume / maxVol) * 38}
                        fill={colors.volume ?? col}
                        opacity="0.38"
                      />
                    </g>
                  );
                })}

                <g pointerEvents="none">
                  {indicator !== 'none' && (
                    <polyline
                      points={averages.flatMap((val, i) => (val === null ? [] : [`${(i + 0.5) * stepX},${chartY(val)}`])).join(' ')}
                      fill="none"
                      stroke="var(--fg)"
                      opacity="0.8"
                      strokeWidth="1.35"
                    />
                  )}
                  {overlayLevels
                    .filter((l) => Number.isFinite(l.price) && l.price >= minP && l.price <= maxP)
                    .map((l, i) => (
                      <g key={i}>
                        <line x1="0" x2="660" y1={chartY(l.price)} y2={chartY(l.price)} stroke="var(--fg)" opacity="0.65" strokeDasharray="5 4" />
                        <text x="654" y={chartY(l.price) - 4} textAnchor="end" fill="var(--fg)" fontSize="10" fontFamily="JetBrains Mono">
                          {l.label} {numFmt(l.price)}
                        </text>
                      </g>
                    ))}
                  {!hideDrawings &&
                    marks.map((m, i) => {
                      const a = xAt(m.a.time);
                      const b = xAt(m.b.time);
                      if (m.kind === 'horizontal') {
                        return <line key={i} x1="0" x2="660" y1={chartY(m.a.price)} y2={chartY(m.a.price)} stroke="var(--fg)" strokeWidth="1.25" />;
                      }
                      if (a === null || b === null) return null;
                      if (m.kind === 'fib') {
                        return fib(m.a.price, m.b.price).map((f) => (
                          <g key={f.ratio}>
                            <line x1={Math.min(a, b)} x2={Math.max(a, b)} y1={chartY(f.price)} y2={chartY(f.price)} stroke="var(--fg)" opacity="0.55" />
                            <text x={Math.max(a, b) + 4} y={chartY(f.price) - 3} fill="var(--fg)" fontSize="9" fontFamily="JetBrains Mono">
                              {f.ratio}
                            </text>
                          </g>
                        ));
                      }
                      return (
                        <g key={i}>
                          <line
                            x1={a}
                            x2={b}
                            y1={chartY(m.a.price)}
                            y2={chartY(m.b.price)}
                            stroke="var(--fg)"
                            strokeWidth="1.4"
                            strokeDasharray={m.kind === 'measure' ? '4 3' : undefined}
                          />
                          {m.kind === 'measure' && (
                            <text
                              x={(a + b) / 2}
                              y={(chartY(m.a.price) + chartY(m.b.price)) / 2 - 8}
                              fill="var(--fg)"
                              fontSize="10"
                              fontFamily="JetBrains Mono"
                            >
                              {change(m.a.price, m.b.price)?.toFixed(2)}%
                            </text>
                          )}
                        </g>
                      );
                    })}
                  {drawStart && xAt(drawStart.time) !== null && (
                    <circle cx={xAt(drawStart.time)!} cy={chartY(drawStart.price)} r="4" fill="var(--fg)" />
                  )}
                  {crossPrice !== null && (
                    <>
                      <line x1="0" x2="660" y1={chartY(crossPrice)} y2={chartY(crossPrice)} stroke="var(--muted)" strokeDasharray="3 4" />
                      <text x="668" y={chartY(crossPrice) - 4} fill="var(--fg)" fontSize="10" fontFamily="JetBrains Mono">
                        {numFmt(crossPrice)}
                      </text>
                    </>
                  )}
                  {hoverIdx !== null && hoverIdx < rows.length && (
                    <line x1={(hoverIdx + 0.5) * stepX} x2={(hoverIdx + 0.5) * stepX} y1="12" y2="294" stroke="var(--muted)" strokeDasharray="3 4" />
                  )}
                </g>
                {[0, Math.floor(rows.length / 2), rows.length - 1].map((idx, k) => (
                  <text
                    key={k}
                    x={k === 2 ? 660 : idx * stepX}
                    y="312"
                    textAnchor={k === 2 ? 'end' : k === 1 ? 'middle' : 'start'}
                    fill="var(--muted)"
                    fontSize="10"
                    fontFamily="JetBrains Mono"
                  >
                    {new Date(rows[idx].time * 1000).toISOString().slice(5, 16).replace('T', ' ')} UTC
                  </text>
                ))}
              </svg>
            ) : null}

            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--muted)]">
              <span>Coinbase Exchange spot candles · Not perpetual liquidity</span>
              <span className="font-mono">{rows.length} bars · Refreshes every 45s</span>
            </div>
          </div>
        </section>

        {/* Collapsible Market Depth & Recent Executions */}
        {showDepth && (
          <section className="xl:col-span-3 border border-[var(--border)] bg-[var(--bg-elevated)] flex flex-col">
            <div className="border-b border-[var(--border)] px-3 py-2 flex items-center justify-between">
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => setBookTab('depth')}
                  className={`px-2 py-1 text-[11px] font-medium cursor-pointer ${
                    bookTab === 'depth' ? 'bg-[var(--bg-muted)] text-[var(--fg)] border border-[var(--border)]' : 'text-[var(--muted)]'
                  }`}
                >
                  Order Book
                </button>
                <button
                  type="button"
                  onClick={() => setBookTab('trades')}
                  className={`px-2 py-1 text-[11px] font-medium cursor-pointer ${
                    bookTab === 'trades' ? 'bg-[var(--bg-muted)] text-[var(--fg)] border border-[var(--border)]' : 'text-[var(--muted)]'
                  }`}
                >
                  Fills ({book.events.length})
                </button>
              </div>
              {bookTab === 'depth' && (
                <div className="flex gap-1 text-[10px] font-mono">
                  {(['both', 'bids', 'asks'] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setDepthSide(s)}
                      className={`px-1.5 py-0.5 uppercase cursor-pointer ${
                        depthSide === s ? 'text-[var(--fg)] underline' : 'text-[var(--muted)]'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {bookTab === 'depth' ? (
              <div className="p-3 text-xs font-mono space-y-2 flex-1">
                <div className="grid grid-cols-3 text-[10px] text-[var(--muted)] pb-1 border-b border-[var(--border)]">
                  <span>Price</span>
                  <span className="text-right">Size</span>
                  <span className="text-right">Total</span>
                </div>

                {currentBook ? (
                  <>
                    {(depthSide === 'both' || depthSide === 'asks') && (
                      <div className="space-y-0.5">
                        {currentBook.asks
                          .slice(0, depthSide === 'both' ? 7 : 14)
                          .reverse()
                          .map((r) => (
                            <div key={`a-${r.price}`} className="relative grid grid-cols-3 py-0.5 px-1">
                              <span
                                className="absolute inset-y-0 right-0 opacity-15 pointer-events-none"
                                style={{ width: `${(r.total / maxDepthTotal) * 100}%`, background: 'var(--fin-down)' }}
                              />
                              <span className="relative text-[var(--fin-down)]">{numFmt(r.price)}</span>
                              <span className="relative text-right">{numFmt(r.size, 3)}</span>
                              <span className="relative text-right text-[var(--muted)]">{numFmt(r.total, 3)}</span>
                            </div>
                          ))}
                      </div>
                    )}

                    <div className="py-1.5 px-2 border-y border-[var(--border)] bg-[var(--bg)] flex items-center justify-between text-[11px]">
                      <span className="text-[var(--muted)]">Spread</span>
                      <span>{spread !== null ? `${spread.toFixed(3)}%` : '—'}</span>
                    </div>

                    {(depthSide === 'both' || depthSide === 'bids') && (
                      <div className="space-y-0.5">
                        {currentBook.bids.slice(0, depthSide === 'both' ? 7 : 14).map((r) => (
                          <div key={`b-${r.price}`} className="relative grid grid-cols-3 py-0.5 px-1">
                            <span
                              className="absolute inset-y-0 right-0 opacity-15 pointer-events-none"
                              style={{ width: `${(r.total / maxDepthTotal) * 100}%`, background: 'var(--fin-up)' }}
                            />
                            <span className="relative text-[var(--fin-up)]">{numFmt(r.price)}</span>
                            <span className="relative text-right">{numFmt(r.size, 3)}</span>
                            <span className="relative text-right text-[var(--muted)]">{numFmt(r.total, 3)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="pt-2 text-[10px] font-sans text-[var(--muted)]">
                      Coinbase Exchange spot L2 · Updated {new Date(currentBook.observedAt).toLocaleTimeString()}
                    </div>
                  </>
                ) : (
                  <div className="py-6 text-center space-y-2">
                    <div className="text-[var(--muted)] font-sans">{depthError || 'Waiting for spot order book…'}</div>
                    {bestBid && bestAsk && (
                      <div className="text-[11px]">
                        Level 1 fallback: <span className="text-[var(--fin-up)]">{numFmt(bestBid)}</span> /{' '}
                        <span className="text-[var(--fin-down)]">{numFmt(bestAsk)}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="p-3 text-xs font-mono space-y-2">
                {book.events.length ? (
                  book.events
                    .slice(-12)
                    .reverse()
                    .map((ev, idx) => {
                      const pos = book.positions.find((p) => p.id === ev.position);
                      return (
                        <div key={idx} className="flex items-center justify-between py-1.5 border-b border-[var(--border)]">
                          <span>
                            {pos?.plan.market ?? 'SIM'} · {ev.kind}
                          </span>
                          <span>
                            {ev.size} @ {numFmt(ev.price)}
                          </span>
                        </div>
                      );
                    })
                ) : (
                  <div className="py-6 text-center font-sans text-[var(--muted)]">
                    No simulated fills recorded yet.
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* Plan-First Execution Ticket */}
        <section className={`${showDepth ? 'xl:col-span-3' : 'xl:col-span-4'} border border-[var(--border)] bg-[var(--bg-elevated)] p-4 space-y-4`}>
          <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
            <div>
              <h2 className="text-sm font-semibold">Simulated Ticket</h2>
              <p className="text-[11px] text-[var(--muted)]">Native perpetuals on hold</p>
            </div>
            <button
              type="button"
              onClick={onNewPlan}
              className="px-2.5 py-1 text-[11px] border border-[var(--border-strong)] hover:border-[var(--fg)] cursor-pointer"
            >
              + New plan
            </button>
          </div>

          {committedSimPlans.length > 0 ? (
            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="text-[11px] text-[var(--muted)]">Committed Setup</span>
                <select
                  value={activePlan?.id ?? ''}
                  onChange={(e) => {
                    setSelectedPlanId(e.target.value);
                    setAckWarnings(false);
                  }}
                  className="w-full border border-[var(--border-strong)] bg-[var(--bg)] px-2.5 py-2 text-xs font-mono"
                >
                  {committedSimPlans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.market} · {p.side.toUpperCase()} · {p.entry} ({p.leverage}x)
                    </option>
                  ))}
                </select>
              </label>

              {activePlan && (
                <>
                  <div className="grid grid-cols-3 gap-2 font-mono text-[11px] border border-[var(--border)] bg-[var(--bg)] p-2.5">
                    <div>
                      <div className="text-[var(--muted)]">Entry</div>
                      <div>{activePlan.entry}</div>
                    </div>
                    <div>
                      <div className="text-[var(--muted)]">Stop</div>
                      <div className="text-[var(--fin-down)]">{activePlan.stop}</div>
                    </div>
                    <div>
                      <div className="text-[var(--muted)]">Target</div>
                      <div className="text-[var(--fin-up)]">{activePlan.target}</div>
                    </div>
                  </div>

                  <label className="block space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] text-[var(--muted)]">Simulated Fill Price</span>
                      <button
                        type="button"
                        disabled={busy || !freshQuote(live.quotes[activePlan.market], live.now)}
                        onClick={() => {
                          const fq = freshQuote(live.quotes[activePlan.market], live.now);
                          if (fq) {
                            setMarket(activePlan.market);
                            setEntryPrice(String(fq.price));
                            setAckWarnings(false);
                          }
                        }}
                        className="text-[11px] font-mono underline text-[var(--fg)] disabled:opacity-40 cursor-pointer"
                      >
                        Use spot mark
                      </button>
                    </div>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={market === activePlan.market ? entryPrice : ''}
                      disabled={market !== activePlan.market}
                      onChange={(e) => {
                        setEntryPrice(e.target.value);
                        setAckWarnings(false);
                      }}
                      placeholder={String(activePlan.entry)}
                      className="w-full border border-[var(--border-strong)] bg-[var(--bg)] px-2.5 py-2 font-mono text-xs"
                    />
                  </label>

                  {ticketMetrics && (
                    <dl className="grid grid-cols-2 gap-2 text-[11px] font-mono border border-[var(--border)] p-2.5">
                      <div>
                        <dt className="text-[var(--muted)] font-sans">Notional</dt>
                        <dd>{money(ticketMetrics.notional)}</dd>
                      </div>
                      <div>
                        <dt className="text-[var(--muted)] font-sans">Est. Margin</dt>
                        <dd>{money(ticketMetrics.margin)}</dd>
                      </div>
                      <div>
                        <dt className="text-[var(--muted)] font-sans">Risk at Stop</dt>
                        <dd className="text-[var(--fin-down)]">{money(ticketMetrics.risk)}</dd>
                      </div>
                      <div>
                        <dt className="text-[var(--muted)] font-sans">Reward / Risk</dt>
                        <dd>{ticketMetrics.ratio.toFixed(2)}R</dd>
                      </div>
                    </dl>
                  )}

                  {/* Live Guard Evaluation */}
                  <div className="border border-[var(--border)] bg-[var(--bg)] p-2.5 space-y-1.5">
                    <div className="flex items-center justify-between font-mono text-[11px]">
                      <span>Guard ({rules.mode})</span>
                      <span className={planGuard?.allowed ? 'text-[var(--fin-up)]' : 'text-[var(--fin-warn)]'}>
                        {planGuard?.allowed ? 'Allowed' : 'Review required'}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--muted)]">
                      {[...(planGuard?.violations || []), ...(planGuard?.unknown || [])].join(' · ') ||
                        'All active Guard rules satisfied.'}
                    </p>
                    {!planGuard?.allowed && (
                      <label className="flex items-center gap-2 pt-1 text-[11px] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={ackWarnings}
                          onChange={(e) => setAckWarnings(e.target.checked)}
                        />
                        <span>Acknowledge current warnings</span>
                      </label>
                    )}
                  </div>

                  {market !== activePlan.market && (
                    <button
                      type="button"
                      onClick={() => setMarket(activePlan.market)}
                      className="w-full py-1.5 border border-[var(--border-strong)] text-xs font-mono cursor-pointer"
                    >
                      Switch chart to {activePlan.market}
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={busy || recovery || market !== activePlan.market || !(Number(entryPrice) > 0)}
                    onClick={() =>
                      void runAction(
                        () =>
                          onAction({
                            type: 'open',
                            planId: activePlan.id,
                            id: crypto.randomUUID(),
                            price: Number(entryPrice),
                            at: nowIso(),
                            rules,
                            ack: ackWarnings,
                            recovery,
                            guardVersion,
                            reviewedWarnings: [...(planGuard?.violations || []), ...(planGuard?.unknown || [])],
                          }),
                        'Simulated position opened.'
                      )
                    }
                    className="w-full py-2.5 bg-[var(--accent)] text-[var(--accent-fg)] font-medium disabled:opacity-40 hover:opacity-90 transition-opacity cursor-pointer"
                  >
                    {planGuard?.allowed ? 'Open simulated position' : 'Evaluate entry / record decision'}
                  </button>
                </>
              )}
            </div>
          ) : (
            <div className="border border-dashed border-[var(--border)] p-4 text-center space-y-3">
              <p className="text-xs text-[var(--muted)]">
                Commit a setup before opening a simulated position.
              </p>
              <button
                type="button"
                onClick={onNewPlan}
                className="w-full py-2 bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-medium cursor-pointer"
              >
                Create commitment blueprint
              </button>
            </div>
          )}

          {usedPlans.length > 0 && (
            <div className="pt-3 border-t border-[var(--border)] space-y-2 text-xs">
              <label className="block space-y-1">
                <span className="text-[11px] text-[var(--muted)]">Recommit Prior Setup</span>
                <select
                  value={reuseId || usedPlans.at(-1)?.id || ''}
                  onChange={(e) => setReuseId(e.target.value)}
                  className="w-full border border-[var(--border)] bg-[var(--bg)] px-2 py-1.5 font-mono text-[11px]"
                >
                  {usedPlans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.market} · {p.side} · {p.entry}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  const p = usedPlans.find((x) => x.id === reuseId) || usedPlans.at(-1);
                  if (p) {
                    void runAction(async () => {
                      const newId = await onRecommit(p);
                      setSelectedPlanId(newId);
                    }, 'New independent plan committed.');
                  }
                }}
                className="w-full py-1.5 border border-[var(--border)] text-[11px] hover:border-[var(--fg)] cursor-pointer"
              >
                Recommit setup
              </button>
            </div>
          )}

          {/* Collapsible Standalone Sizing Calculator */}
          <details className="pt-3 border-t border-[var(--border)] text-xs">
            <summary className="cursor-pointer font-medium text-[var(--fg)]">
              Position Sizing Calculator
            </summary>
            <div className="mt-3 space-y-2.5">
              <p className="text-[11px] text-[var(--muted)]">Estimate only. Cannot mutate committed blueprints.</p>
              {activePlan && (
                <button
                  type="button"
                  onClick={() =>
                    setCalc({
                      entry: String(activePlan.entry),
                      stop: String(activePlan.stop),
                      target: String(activePlan.target),
                      quantity: String(activePlan.size),
                      leverage: String(activePlan.leverage),
                      side: activePlan.side,
                    })
                  }
                  className="w-full py-1 border border-[var(--border)] text-[11px] cursor-pointer"
                >
                  Copy committed setup
                </button>
              )}
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-[10px] text-[var(--muted)]">Side</span>
                  <select
                    value={calc.side}
                    onChange={(e) => setCalc({ ...calc, side: e.target.value as 'long' | 'short' })}
                    className="w-full border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-xs"
                  >
                    <option value="long">Long</option>
                    <option value="short">Short</option>
                  </select>
                </label>
                {(['entry', 'stop', 'target', 'quantity', 'leverage'] as const).map((k) => (
                  <label key={k} className="space-y-1">
                    <span className="text-[10px] text-[var(--muted)] capitalize">{k}</span>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={calc[k]}
                      onChange={(e) => setCalc({ ...calc, [k]: e.target.value })}
                      className="w-full border border-[var(--border)] bg-[var(--bg)] px-2 py-1 font-mono text-xs"
                    />
                  </label>
                ))}
              </div>
              <div className="flex gap-1">
                {[25, 50, 75, 100].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    disabled={v.available === null || v.available <= 0 || !(Number(calc.entry) > 0)}
                    onClick={() =>
                      setCalc({
                        ...calc,
                        quantity: (
                          (((Math.max(0, v.available ?? 0) * pct) / 100) * Number(calc.leverage)) /
                          Number(calc.entry)
                        ).toFixed(4),
                      })
                    }
                    className="flex-1 py-1 border border-[var(--border)] font-mono text-[10px] disabled:opacity-40 cursor-pointer"
                  >
                    {pct}%
                  </button>
                ))}
              </div>
              {calcEstimate && (
                <div className="grid grid-cols-2 gap-2 font-mono text-[11px] border border-[var(--border)] p-2 bg-[var(--bg)]">
                  <div>Margin: {money(calcEstimate.margin)}</div>
                  <div>R/R: {calcEstimate.ratio.toFixed(2)}R</div>
                  <div className="text-[var(--fin-down)]">Risk: {money(calcEstimate.risk)}</div>
                  <div className="text-[var(--fin-up)]">Reward: {money(calcEstimate.reward)}</div>
                </div>
              )}
            </div>
          </details>

          {ticketMsg && (
            <div role="status" className="text-[11px] font-mono border border-[var(--border)] bg-[var(--bg)] p-2">
              {ticketMsg}
            </div>
          )}

          <div className="pt-2 border-t border-[var(--border)] flex items-center justify-between text-[11px]">
            <button type="button" onClick={onLantern} className="underline text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer">
              Lantern Coaching ↗
            </button>
            <span className="text-[var(--muted)]">Simulated equity only</span>
          </div>
        </section>
      </div>

      {/* Collapsible Bottom Positions / History / Assets / Devnet Dock */}
      <section className="border border-[var(--border)] bg-[var(--bg-elevated)]">
        <div className="px-4 py-2.5 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="Account dock">
            {([
              ['positions', `Positions (${openPositions.length})`],
              ['history', `Trade History (${book.events.length})`],
              ['assets', 'Account Health'],
              ['devnet', 'Devnet Diagnostics'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={dockTab === key}
                onClick={() => {
                  setDockTab(key);
                  setDockCollapsed(false);
                }}
                className={`px-3 py-1.5 text-xs font-medium cursor-pointer ${
                  dockTab === key
                    ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                    : 'text-[var(--muted)] hover:text-[var(--fg)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setDockCollapsed((c) => !c)}
            className="text-xs font-mono text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
          >
            {dockCollapsed ? 'Expand dock' : 'Collapse dock'}
          </button>
        </div>

        {!dockCollapsed && (
          <div className="p-4">
            {dockTab === 'positions' && (
              <>
                {!openPositions.length ? (
                  <p className="text-xs text-[var(--muted)]">No open simulated positions.</p>
                ) : (
                  <div className="space-y-2">
                    {openPositions.map((p) => {
                      const pv = positionValue(p, live.quotes, live.now);
                      const inp = reductions[p.id] || {};
                      const exitVal = inp.price ?? String(p.entry);
                      const qtyVal = inp.quantity ?? String(p.remaining);
                      const updateRed = (vals: { price?: string; quantity?: string }) =>
                        setReductions((old) => ({ ...old, [p.id]: { ...old[p.id], ...vals } }));

                      return (
                        <details key={p.id} className="border border-[var(--border)] bg-[var(--bg)]">
                          <summary className="px-3 py-2.5 grid grid-cols-2 sm:grid-cols-6 gap-2 items-center text-xs cursor-pointer">
                            <div>
                              <span className="font-semibold">{p.plan.market}</span>{' '}
                              <span className="font-mono text-[11px] uppercase text-[var(--muted)]">
                                {p.plan.side} · {p.plan.leverage}x
                              </span>
                            </div>
                            <div className="font-mono">Qty {p.remaining}</div>
                            <div className="font-mono">Entry {money(p.entry)}</div>
                            <div className="font-mono">Mark {money(pv?.mark ?? null)}</div>
                            <div
                              className={`font-mono font-semibold ${
                                (pv?.pnl ?? 0) > 0
                                  ? 'text-[var(--fin-up)]'
                                  : (pv?.pnl ?? 0) < 0
                                    ? 'text-[var(--fin-down)]'
                                    : ''
                              }`}
                            >
                              uPnL {money(pv?.pnl ?? null)}
                            </div>
                            <div className="text-right font-mono text-[11px] underline">Manage</div>
                          </summary>
                          <div className="p-3 border-t border-[var(--border)] bg-[var(--bg-elevated)] flex flex-wrap items-end gap-3 text-xs">
                            <label className="space-y-1">
                              <span className="text-[11px] text-[var(--muted)]">Simulated Exit Price</span>
                              <input
                                type="number"
                                min="0"
                                step="any"
                                value={exitVal}
                                onChange={(e) => updateRed({ price: e.target.value })}
                                className="block w-36 border border-[var(--border-strong)] bg-[var(--bg)] px-2 py-1.5 font-mono"
                              />
                            </label>
                            <button
                              type="button"
                              disabled={!freshQuote(live.quotes[p.plan.market], live.now)}
                              onClick={() => {
                                const fq = freshQuote(live.quotes[p.plan.market], live.now);
                                if (fq) updateRed({ price: String(fq.price) });
                              }}
                              className="px-2.5 py-1.5 border border-[var(--border)] text-[11px] cursor-pointer"
                            >
                              Use spot mark
                            </button>
                            <label className="space-y-1">
                              <span className="text-[11px] text-[var(--muted)]">Reduce Qty</span>
                              <input
                                type="number"
                                min="0"
                                step="any"
                                value={qtyVal}
                                onChange={(e) => updateRed({ quantity: e.target.value })}
                                className="block w-28 border border-[var(--border-strong)] bg-[var(--bg)] px-2 py-1.5 font-mono"
                              />
                            </label>
                            <div className="flex gap-1">
                              {[25, 50, 75, 100].map((pct) => (
                                <button
                                  key={pct}
                                  type="button"
                                  onClick={() => updateRed({ quantity: String((p.remaining * pct) / 100) })}
                                  className="px-2 py-1.5 border border-[var(--border)] font-mono text-[11px] cursor-pointer"
                                >
                                  {pct}%
                                </button>
                              ))}
                            </div>
                            <button
                              type="button"
                              disabled={busy || !(Number(exitVal) > 0) || !(Number(qtyVal) > 0) || Number(qtyVal) > p.remaining}
                              onClick={() =>
                                void runAction(
                                  () =>
                                    onAction({
                                      type: 'reduce',
                                      id: p.id,
                                      price: Number(exitVal),
                                      quantity: Number(qtyVal),
                                      at: nowIso(),
                                    }),
                                  'Position reduced.'
                                )
                              }
                              className="px-3 py-1.5 bg-[var(--accent)] text-[var(--accent-fg)] font-medium disabled:opacity-40 cursor-pointer"
                            >
                              Reduce
                            </button>
                            <button
                              type="button"
                              disabled={busy || !(Number(exitVal) > 0)}
                              onClick={() =>
                                void runAction(
                                  () =>
                                    onAction({
                                      type: 'reduce',
                                      id: p.id,
                                      price: Number(exitVal),
                                      quantity: 'all',
                                      at: nowIso(),
                                    }),
                                  'Position closed.'
                                )
                              }
                              className="px-3 py-1.5 border border-[var(--border-strong)] font-medium hover:border-[var(--fg)] cursor-pointer"
                            >
                              Close 100%
                            </button>
                          </div>
                        </details>
                      );
                    })}
                  </div>
                )}
              </>
            )}

            {dockTab === 'history' && (
              <div className="space-y-3">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-[var(--muted)]">Simulated paper fills</span>
                  <button type="button" onClick={onReplay} className="underline cursor-pointer">
                    Reconstruct in Replay ↗
                  </button>
                </div>
                {!book.events.length ? (
                  <p className="text-xs text-[var(--muted)]">No recorded simulated fills yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs font-mono border-collapse">
                      <thead>
                        <tr className="border-b border-[var(--border)] text-left text-[var(--muted)]">
                          <th className="py-2 pr-4">Market</th>
                          <th className="py-2 pr-4">Event</th>
                          <th className="py-2 pr-4 text-right">Size</th>
                          <th className="py-2 pr-4 text-right">Fill Price</th>
                          <th className="py-2 text-right">Timestamp</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border)]">
                        {book.events
                          .slice()
                          .reverse()
                          .map((ev, i) => (
                            <tr key={i}>
                              <td className="py-2 pr-4">{book.positions.find((p) => p.id === ev.position)?.plan.market ?? 'Unknown'}</td>
                              <td className="py-2 pr-4 uppercase">{ev.kind}</td>
                              <td className="py-2 pr-4 text-right">{ev.size}</td>
                              <td className="py-2 pr-4 text-right">{money(ev.price)}</td>
                              <td className="py-2 text-right text-[var(--muted)]">{new Date(ev.at).toLocaleString()}</td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {dockTab === 'assets' && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs font-mono">
                {[
                  ['Realized Balance', money(v.balance)],
                  ['Estimated Equity', money(v.equity)],
                  ['Reserved Margin', money(v.used)],
                  ['Available Margin', money(v.available)],
                ].map(([label, val]) => (
                  <div key={label} className="border border-[var(--border)] bg-[var(--bg)] p-3">
                    <div className="font-sans text-[11px] text-[var(--muted)]">{label}</div>
                    <div className="text-sm font-semibold mt-1">{val}</div>
                  </div>
                ))}
              </div>
            )}

            {dockTab === 'devnet' && (
              <div className="text-xs">
                <VelocityReadiness />
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
