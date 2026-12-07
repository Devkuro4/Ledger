import { terminalCoachContext, type TerminalCoachContext } from '../terminal-coach';
import {entrySignal,signalText} from '../behavior-signals';
import React, { useEffect, useRef, useState } from 'react';
import {
  Star,
  SlidersHorizontal,
  Undo2,
  Trash2,
  Eye,
  EyeOff,
  PanelRightClose,
  PanelRightOpen,
  Search,
  ChartCandlestick,
  ClipboardList,
  Layers,
  LayoutGrid,
} from 'lucide-react';
import type { Paper } from '../paper';
import type { Execution, Plan, Rules } from '../engine';
import type { TradeAction } from '../account-transactions';
import { useLivePrices } from '../live-prices';
import { freshQuote, positionValue, valuation, products } from '../valuation';
import { fillAssessment } from '../paper';
import { planState } from '../commit-model';
import { sma, ema, fib, change, sizing } from '../pro-chart-model';
import type { Drawing, ChartPoint } from '../pro-chart-model';
import { validColor } from '../appearance-model';
import { spotStats, spotChange, spotSpread, filterMarkets } from '../market-ribbon-model';
import { apiPost } from '../api';
import './terminal-layout.css';
import { DirectPaperTicket } from './DirectPaperTicket';
import { PaperBalanceControl } from './PaperBalanceControl';
import { applyLiveCandle } from '../live-candles';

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
type Depth = { source?: string; slot?: number; market: string; observedAt: string; bids: DepthRow[]; asks: DepthRow[] };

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

function MarketSparkline({ closes }: { closes: number[] }) {
  if (closes.length < 2) return null;
  const low = Math.min(...closes);
  const range = Math.max(...closes) - low;
  const points = closes.map((price, i) => `${(i * 112) / (closes.length - 1)},${range ? 27 - ((price - low) * 24) / range : 15}`);
  return (
    <svg className="terminal-market-sparkline" viewBox="0 0 112 30" preserveAspectRatio="none" aria-hidden="true">
      <path d={`M${points.join(' L')} L112,30 L0,30 Z`} fill="currentColor" opacity=".08" />
      <polyline points={points.join(' ')} fill="none" stroke="currentColor" strokeWidth="1.15" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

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
  renderLantern,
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
  onReplay: (id: string) => void;
  renderLantern?: (context: TerminalCoachContext) => React.ReactNode;
}) {
  const live = useLivePrices();
  const [market, setMarket] = useState(initialMarket || 'SOL-PERP');
  const [interval, setIntervalState] = useState<(typeof INTERVALS)[number]>('15m');
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [chartBusy, setChartBusy] = useState(true);
  const [chartError, setChartError] = useState('');
  const [chartRev, setChartRev] = useState(0);
  const [zoom, setZoom] = useState(40);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [chartType, setChartType] = useState<'candles' | 'line' | 'area'>('candles');
  const [tool, setTool] = useState<'cursor' | Drawing['kind']>('cursor');
  const [drawStart, setDrawStart] = useState<ChartPoint | null>(null);
  const [drawings, setDrawings] = useState<Record<string, Drawing[]>>({});
  const [indicator, setIndicator] = useState<'none' | 'sma' | 'ema'>('none');
  const [hideDrawings, setHideDrawings] = useState(false);
  const [crossPrice, setCrossPrice] = useState<number | null>(null);
  const [snapOhlc, setSnapOhlc] = useState(false);
  const [fitPlan, setFitPlan] = useState(true);
  const chartViewport = useRef<HTMLDivElement>(null);
  const [chartWidth, setChartWidth] = useState(800);
  const chartSection = useRef<HTMLElement>(null);
  const marketsSection = useRef<HTMLElement>(null);
  const [mobileSection, setMobileSection] = useState('Chart');
  const [marketCloses, setMarketCloses] = useState<Record<string, number[]>>({});
  const ticketSection = useRef<HTMLElement>(null);
  const dockSection = useRef<HTMLElement>(null);
  const [showTools, setShowTools] = useState(false);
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

  // Collapsible side panels
  const [showDepth, setShowDepth] = useState(false);
  const [bookTab, setBookTab] = useState<'depth' | 'trades'>('depth');
  const [depthSide, setDepthSide] = useState<'both' | 'bids' | 'asks'>('both');
  const [depthVenue, setDepthVenue] = useState<'phoenix'|'coinbase'>('phoenix');
  const [depthData, setDepthData] = useState<Depth | null>(null);
  const [depthError, setDepthError] = useState('');

  // Execution ticket state
  const committedSimPlans = plans.filter(
    (p) => (p.platform === 'simulation' || (!p.platform && p.accountId === 'preview')) && planState(p, plans, executions, book.positions) === 'committed'
  );
  const usedPlans = plans.filter(
    (p) => (p.platform === 'simulation' || (!p.platform && p.accountId === 'preview')) && !p.draft && planState(p, plans, executions, book.positions) !== 'committed'
  );
  const [ticketMode,setTicketMode]=useState<'direct'|'commitment'>(committedSimPlans.some(p=>p.id===preferredPlan)?'commitment':'direct');
  const [selectedPlanId, setSelectedPlanId] = useState(preferredPlan || committedSimPlans.find(p => p.market === market)?.id || '');
  const activePlan = committedSimPlans.find((p) => p.id === selectedPlanId && p.market === market) ?? committedSimPlans.find(p => p.market === market);

  const [entryPrice, setEntryPrice] = useState('');
  const [ackWarnings, setAckWarnings] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ticketMsg, setTicketMsg] = useState('');
  const [reuseId, setReuseId] = useState('');
  const [dockTab, setDockTab] = useState<'positions' | 'history' | 'assets'>('positions');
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
    if (preferredPlan) { setTicketMode('commitment'); setSelectedPlanId(preferredPlan); setEntryPrice(''); setAckWarnings(false); }
  }, [preferredPlan]);

  useEffect(() => { setEntryPrice(''); setAckWarnings(false); }, [activePlan?.id]);
  useEffect(() => { setAckWarnings(false); }, [guardVersion, market]);

  useEffect(() => {
    const viewport = chartViewport.current;
    if (!viewport) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width > 0) setChartWidth(Math.max(260, Math.floor(entry.contentRect.width)));
    });
    observer.observe(viewport);
    return () => observer.disconnect();
  }, []);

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

  useEffect(() => {
    let active = true;
    for (const { id } of MARKETS) {
      void apiPost('/api/market/candles', { market: id, interval: '1h' })
        .then((data: Snapshot) => {
          if (!active || data.market !== id || !Array.isArray(data.candles)) return;
          const closes = data.candles.slice(-24).map((candle) => candle.close).filter((close) => Number.isFinite(close));
          setMarketCloses((current) => ({ ...current, [id]: closes }));
        })
        .catch(() => { /* Quote cards remain usable when history is unavailable. */ });
    }
    return () => { active = false; };
  }, []);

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
        const r = await apiPost(depthVenue === 'phoenix' ? '/api/phoenix/depth' : '/api/market/depth', { market });
        if (alive) {
          setDepthData(r);
          setDepthError('');
        }
      } catch {
        if (alive) setDepthError(depthVenue === 'phoenix' ? 'Phoenix perpetual depth unavailable' : 'Spot depth unavailable');
      } finally {
        pending = false;
      }
    }
    if (!showDepth) return;
    void load();
    const timer = window.setInterval(load, 15000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [market, showDepth, depthVenue]);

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

  const snapshotTicker = snapshot?.market === market ? snapshot.ticker : null;
  const observedQuote: import("../valuation").Quote | undefined = snapshotTicker && Number.isFinite(Number(snapshotTicker.price)) && Number(snapshotTicker.price)>0 && Number.isFinite(Date.parse(snapshotTicker.time)) ? {price:Number(snapshotTicker.price),time:Date.parse(snapshotTicker.time)} : undefined;
  const q = freshQuote(live.quotes[market], live.now) ?? freshQuote(observedQuote, live.now);
  const lastObservedPrice = live.quotes[market]?.price ?? observedQuote?.price ?? (snapshot?.market===market ? snapshot.candles.at(-1)?.close : undefined);
  useEffect(()=>{if(!q)return;setSnapshot(old=>{
    if(!old||old.market!==market||old.interval!==interval){if(!chartError)return old;return {market,product:products[market as keyof typeof products],interval,source:'Observed Coinbase spot ticks only',candles:applyLiveCandle([],q,interval),ticker:null,observedAt:new Date(q.time).toISOString()};}
    if(old.ticker&&q.time<Date.parse(old.ticker.time))return old;
    const candles=applyLiveCandle(old.candles,q,interval);return candles===old.candles?old:{...old,candles};
  });},[q?.price,q?.time,market,interval,snapshot?.observedAt,chartError]);
  const stats = q?.stats;
  const pct24 = q ? spotChange(q.price, stats?.open) : null;
  const currentBook = depthData?.market === market && (depthVenue === 'phoenix' ? depthData.source === 'Phoenix perpetuals L2' : depthData.source !== 'Phoenix perpetuals L2') && live.now - Date.parse(depthData.observedAt) < 35000 ? depthData : null;
  const bestBid = (depthVenue === 'coinbase' ? currentBook?.bids[0]?.price : undefined) ?? stats?.bid;
  const bestAsk = (depthVenue === 'coinbase' ? currentBook?.asks[0]?.price : undefined) ?? stats?.ask;
  const depthSpread = spotSpread(currentBook?.bids[0]?.price, currentBook?.asks[0]?.price);
  const spread = spotSpread(bestBid, bestAsk);
  const maxDepthTotal = Math.max(1, ...(currentBook ? [...currentBook.bids, ...currentBook.asks].map((r) => r.total) : []));

  // Chart calculations
  const allCandles = snapshot?.market === market && snapshot.interval === interval ? snapshot.candles : [];
  const rows = allCandles.slice(-zoom);
  const openPositions = book.positions.filter((p) => p.status === 'open');
  const openMarketPositions = openPositions.filter((p) => p.plan.market === market);
  const activePlanOnMarket = ticketMode==='commitment' && activePlan && activePlan.market === market ? activePlan : null;

  const candleLow = rows.length ? Math.min(...rows.map((c) => c.low)) : 0;
  const candleHigh = rows.length ? Math.max(...rows.map((c) => c.high)) : 1;
  const candleSpan = Math.max(candleHigh - candleLow, candleHigh * 0.015, 1e-6);
  const inChartBand = (price: number) =>
    price >= candleLow - candleSpan * 3 && price <= candleHigh + candleSpan * 3;

  const extraScalePrices = fitPlan
    ? [
        ...(activePlanOnMarket ? [activePlanOnMarket.entry, activePlanOnMarket.stop, activePlanOnMarket.target] : []),
        ...openMarketPositions.flatMap((p) => [p.entry, p.plan.stop, p.plan.target].filter((price) => price > 0)),
        ...(q?.price && Number.isFinite(q.price) ? [q.price] : []),
      ].filter((n) => Number.isFinite(n) && n > 0 && inChartBand(n))
    : [];

  const low = rows.length ? Math.min(candleLow, ...extraScalePrices) : 0;
  const high = rows.length ? Math.max(candleHigh, ...extraScalePrices) : 1;
  const pad = Math.max((high - low) * 0.09, high * 0.0005);
  const minP = low - pad;
  const maxP = high + pad;

  const compactChart = chartWidth < 460;
  const chartPlotW = chartWidth - (compactChart ? 92 : 126);
  const chartPlotTop = 16;
  const chartPlotBottom = 240;
  const chartPlotH = chartPlotBottom - chartPlotTop;
  const chartY = (v: number) => chartPlotTop + ((maxP - v) / Math.max(maxP - minP, 1e-9)) * chartPlotH;
  const stepX = chartPlotW / Math.max(1, rows.length);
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
    if (pt.x < 0 || pt.x >= chartPlotW || pt.y < chartPlotTop || pt.y > chartPlotBottom) return null;
    const idx = Math.min(rows.length - 1, Math.floor(pt.x / stepX));
    const c = rows[idx];
    const rawPrice = maxP - ((pt.y - chartPlotTop) / chartPlotH) * (maxP - minP);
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

  type ChartLevelOverlay = {
    key: string;
    price: number;
    label: string;
    color: string;
    dash?: string;
    width?: number;
  };

  const overlayLevels: ChartLevelOverlay[] = [
    ...(activePlanOnMarket
      ? [
          { key: 'plan-target', price: activePlanOnMarket.target, label: 'TARGET', color: 'var(--fin-up)', dash: '4 4', width: 1.25 },
          { key: 'plan-entry', price: activePlanOnMarket.entry, label: 'PLAN', color: 'var(--fg)', dash: '2 4', width: 1.15 },
          { key: 'plan-stop', price: activePlanOnMarket.stop, label: 'STOP', color: 'var(--fin-down)', dash: '4 4', width: 1.25 },
        ]
      : []),
    ...openMarketPositions.flatMap((p) => {
      const items: ChartLevelOverlay[] = [
        {
          key: `pos-entry-${p.id}`,
          price: p.entry,
          label: `${p.plan.side === 'long' ? 'LONG' : 'SHORT'} ENTRY`,
          color: p.plan.side === 'long' ? 'var(--fin-up)' : 'var(--fin-down)',
          width: 1.6,
        },
      ];
      if (!activePlanOnMarket || activePlanOnMarket.id !== p.plan.id) {
        items.push(
          { key: `pos-target-${p.id}`, price: p.plan.target, label: 'POS TARGET', color: 'var(--fin-up)', dash: '4 4', width: 1.1 },
          { key: `pos-stop-${p.id}`, price: p.plan.stop, label: 'POS STOP', color: 'var(--fin-down)', dash: '4 4', width: 1.1 }
        );
      }
      return items;
    }),
  ];

  // Reserve room for the live price pill alongside the plan and position labels.
  const spotLevel: ChartLevelOverlay | null = q && q.price >= minP && q.price <= maxP
    ? { key: 'spot', price: q.price, label: '', color: 'var(--fg)' }
    : null;
  const placedLevels = (() => {
    const visible = [...overlayLevels, ...(spotLevel ? [spotLevel] : [])]
      .filter((l) => Number.isFinite(l.price) && l.price >= minP && l.price <= maxP)
      .map((l) => ({ ...l, rawY: chartY(l.price), labelY: chartY(l.price) }))
      .sort((a, b) => a.rawY - b.rawY);
    const minGap = Math.min(17, (chartPlotH - 14) / Math.max(1, visible.length - 1));
    for (let i = 0; i < visible.length; i++) {
      visible[i].labelY = Math.max(chartPlotTop + 8, Math.min(chartPlotBottom - 6, visible[i].labelY));
      if (i > 0 && visible[i].labelY - visible[i - 1].labelY < minGap) {
        visible[i].labelY = Math.min(chartPlotBottom - 6, visible[i - 1].labelY + minGap);
      }
    }
    for (let i = visible.length - 2; i >= 0; i--) {
      if (visible[i + 1].labelY - visible[i].labelY < minGap) {
        visible[i].labelY = Math.max(chartPlotTop + 8, visible[i + 1].labelY - minGap);
      }
    }
    return visible;
  })();

  const spotLabelY = placedLevels.find((level) => level.key === 'spot')?.labelY;
  const labelNear = (y: number) => placedLevels.some((level) => Math.abs(level.labelY - y) < 14);

  // Actual Entry & Exit markers mapped onto visible candles
  const candleIntervalSec =
    rows.length >= 2 ? Math.max(60, rows[1].time - rows[0].time) : 900;
  const chartFills = (() => {
    if (!rows.length) return [];
    const firstT = rows[0].time;
    const lastT = rows[rows.length - 1].time + candleIntervalSec;
    return book.events
      .map((ev, idx) => {
        const pos = book.positions.find((p) => p.id === ev.position);
        if (!pos || pos.plan.market !== market) return null;
        const t = Date.parse(ev.at) / 1000;
        if (!Number.isFinite(t) || t < firstT || t > lastT) return null;
        let barIdx = rows.findIndex((c) => t >= c.time && t < c.time + candleIntervalSec);
        if (barIdx < 0) {
          barIdx = rows.reduce(
            (best, c, i) => (Math.abs(c.time - t) < Math.abs(rows[best].time - t) ? i : best),
            0
          );
        }
        return {
          key: `${ev.position}-${ev.kind}-${idx}`,
          positionId: ev.position,
          kind: ev.kind as 'open' | 'close',
          side: pos.plan.side,
          price: ev.price,
          size: ev.size,
          at: ev.at,
          x: (barIdx + 0.5) * stepX,
          y: chartY(ev.price),
          pnl: pos.status === 'closed' ? pos.pnl : undefined,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null && x.price >= minP && x.price <= maxP);
  })();

  const v = valuation(book, live.quotes, live.now);
  const positionMark = (pos: Paper['positions'][number]) => {
    const fq = freshQuote(live.quotes[pos.plan.market], live.now);
    if (fq) return { price: fq.price, fresh: true };
    const stale = live.quotes[pos.plan.market];
    if (stale && Number.isFinite(stale.price) && stale.price > 0) {
      return { price: stale.price, fresh: false };
    }
    if (pos.plan.market === market && lastObservedPrice && Number.isFinite(lastObservedPrice) && lastObservedPrice > 0) {
      return { price: lastObservedPrice, fresh: false };
    }
    return { price: pos.entry, fresh: false };
  };
  const liveOrFallbackPnl = openPositions.reduce((sum, pos) => {
    const mk = positionMark(pos);
    return sum + (mk.price - pos.entry) * pos.remaining * (pos.plan.side === 'long' ? 1 : -1);
  }, 0);
  const effectiveEquity = v.equity ?? book.equity + liveOrFallbackPnl;
  const effectiveAvailable = v.available ?? Math.max(0, effectiveEquity - v.used);
  const offRangeOpenPositions = openMarketPositions.filter((p) => p.entry < minP || p.entry > maxP);
  const nowIso = () => new Date().toISOString();
  const planGuard =
    activePlan && market === activePlan.market
      ? fillAssessment(book, rules, activePlan, Number(entryPrice) > 0 ? Number(entryPrice) : activePlan.entry, nowIso(), ackWarnings)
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

  const actionLock = useRef(false);
  const runAction = async (fn: () => Promise<void>, successText: string) => {
    if (actionLock.current) return;
    actionLock.current = true;
    setBusy(true);
    setTicketMsg('');
    try {
      await fn();
      setTicketMsg(successText);
    } catch (e) {
      setTicketMsg(e instanceof Error ? e.message : String(e));
    } finally {
      actionLock.current = false;
      setBusy(false);
    }
  };

  const jumpTo = (label: string, section: HTMLElement | null) => {
    setMobileSection(label);
    window.requestAnimationFrame(() => {
      section?.focus({ preventScroll: true });
      section?.scrollIntoView({ block: 'start' });
    });
  };

  const visibleMarkets = filterMarkets(MARKETS, marketQuery, favorites, onlyFavs);

  return (
    <div className="ledger-terminal" data-mobile-section={mobileSection}>
      <section className="terminal-balance-strip" aria-label="Account summary">
        <div className="terminal-balance-item">
          <span>Realized Balance</span>
          <strong>{money(v.balance)}</strong>
          <small>{openPositions.length} open position{openPositions.length === 1 ? '' : 's'}</small>
        </div>
        <div className="terminal-balance-item">
          <span>Est. Equity</span>
          <strong>{money(effectiveEquity)}</strong>
          <small>{v.equity !== null ? 'Live mark' : 'Estimated mark'}</small>
        </div>
        <div className="terminal-balance-item">
          <span>Unrealized P&amp;L</span>
          <strong data-direction={liveOrFallbackPnl > 0 ? 'up' : liveOrFallbackPnl < 0 ? 'down' : undefined}>
            {`${liveOrFallbackPnl > 0 ? '+' : liveOrFallbackPnl < 0 ? '−' : ''}${money(Math.abs(liveOrFallbackPnl))}`}
          </strong>
          <small>{v.pnl !== null ? 'All quotes live' : 'Using latest available marks'}</small>
        </div>
        <div className="terminal-balance-item">
          <span>Available Margin</span>
          <strong>{money(effectiveAvailable)}</strong>
          <small>Reserved {money(v.used)}</small>
        </div>
      </section>
      <div className="terminal-trading-frame">
        <div className="terminal-market-workspace">
        <section
          className="ledger-terminal-chart"
          ref={chartSection}
          tabIndex={-1}
          aria-label="Market chart"
        >
          <header className="terminal-chart-header">
            <div className="terminal-chart-identity">
              <div className="terminal-chart-symbol">
                <span className="terminal-symbol-icon" aria-hidden="true">{market.split('-')[0].slice(0, 1)}</span>
                <h1>{market}</h1>
              </div>
              <div className="terminal-chart-quote">
                <strong>{q ? money(q.price) : '—'}</strong>
                <span className="terminal-price-change" data-direction={pct24 === null ? undefined : pct24 >= 0 ? 'up' : 'down'}>
                  {pct24 === null ? '24h change unavailable' : `${pct24 >= 0 ? '+' : ''}${pct24.toFixed(2)}% · 24h`}
                </span>
              </div>
              <p className="ledger-terminal-muted">Coinbase spot reference · {q ? 'Live' : live.status}</p>
            </div>
            <div className="terminal-chart-actions">
              <details className="terminal-market-details">
                <summary>Market stats</summary>
                <dl>
                  {[
                    ['24h high', numFmt(stats?.high)],
                    ['24h low', numFmt(stats?.low)],
                    ['24h volume', compactFmt(stats?.volume)],
                    ['Best bid', numFmt(bestBid)],
                    ['Best ask', numFmt(bestAsk)],
                    ['Spread', spread !== null ? `${spread.toFixed(3)}%` : '—'],
                  ].map(([label, value]) => (
                    <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
                  ))}
                </dl>
              </details>
              <button
                type="button"
                onClick={() => setShowDepth((shown) => !shown)}
                aria-expanded={showDepth}
                aria-label={showDepth ? 'Hide order book' : 'Show order book'}
                title={showDepth ? 'Hide order book' : 'Show order book'}
              >
                {showDepth ? <PanelRightClose size={16} /> : <PanelRightOpen size={16} />}
              </button>
            </div>
          </header>

          {/* Chart Toolbar */}
          <div className="terminal-chart-toolbar">
            <div className="terminal-intervals" role="group" aria-label="Chart interval">
              {INTERVALS.map((iv) => (
                <button
                  key={iv}
                  type="button"
                  onClick={() => setIntervalState(iv)}
                  aria-pressed={interval === iv}
                  className={`px-2 py-1 text-[11px] font-mono cursor-pointer ${
                    interval === iv
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                      : 'text-[var(--muted)] hover:text-[var(--fg)]'
                  }`}
                >
                  {iv}
                </button>
              ))}
            </div>
            <button type="button" className="terminal-tools-button" aria-expanded={showTools} aria-controls="terminal-chart-tools" onClick={() => setShowTools((shown) => !shown)}>
              <SlidersHorizontal size={14} aria-hidden="true" /> <span>Tools</span>
            </button>
          </div>
          <div id="terminal-chart-tools" hidden={!showTools}>
            <div className="terminal-advanced-chart">
              <div className="flex flex-wrap items-center gap-1">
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
                <button
                  type="button"
                  aria-pressed={fitPlan}
                  onClick={() => setFitPlan((v) => !v)}
                  className={`px-2 py-1 text-[11px] font-mono border cursor-pointer ${
                    fitPlan
                      ? 'border-[var(--fg)] text-[var(--fg)] bg-[var(--bg-muted)]'
                      : 'border-[var(--border)] text-[var(--muted)] hover:text-[var(--fg)]'
                  }`}
                  title="Auto-scale chart to show Plan Entry, Stop, and Target"
                >
                  Fit Plan
                </button>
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

          </div>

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
          <div className="terminal-chart-viewport" ref={chartViewport}>
            {chartBusy && !snapshot ? (
              <div className="terminal-chart-empty border border-[var(--border)] bg-[var(--bg)] flex items-center justify-center text-xs font-mono text-[var(--muted)]">
                Loading Coinbase spot candles…
              </div>
            ) : chartError && !snapshot ? (
              <div className="terminal-chart-empty border border-[var(--border)] bg-[var(--bg)] flex flex-col items-center justify-center p-4 text-center">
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
                viewBox={`0 0 ${chartWidth} 324`}
                preserveAspectRatio="none"
                className={`terminal-chart-svg select-none ${tool !== 'cursor' ? 'cursor-crosshair' : ''}`}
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
                <defs>
                  <clipPath id="term-plot-clip">
                    <rect x="0" y={chartPlotTop} width={chartPlotW} height={chartPlotH} />
                  </clipPath>
                </defs>
                <rect width={chartWidth} height="324" fill={colors.background ?? 'var(--chart-bg)'} rx="8" />

                {/* Shaded Plan Reward / Risk & Entry Zones */}
                <g clipPath="url(#term-plot-clip)">
                  {activePlanOnMarket && (
                    <>
                      <rect
                        x="0"
                        width={chartPlotW}
                        y={Math.min(chartY(activePlanOnMarket.entry), chartY(activePlanOnMarket.target))}
                        height={Math.abs(chartY(activePlanOnMarket.entry) - chartY(activePlanOnMarket.target))}
                        fill="var(--fin-up)"
                        fillOpacity="0.055"
                      />
                      <rect
                        x="0"
                        width={chartPlotW}
                        y={Math.min(chartY(activePlanOnMarket.entry), chartY(activePlanOnMarket.stop))}
                        height={Math.abs(chartY(activePlanOnMarket.entry) - chartY(activePlanOnMarket.stop))}
                        fill="var(--fin-down)"
                        fillOpacity="0.055"
                      />
                      {activePlanOnMarket.entryMin && activePlanOnMarket.entryMax && (
                        <rect
                          x="0"
                          width={chartPlotW}
                          y={Math.min(chartY(activePlanOnMarket.entryMin), chartY(activePlanOnMarket.entryMax))}
                          height={Math.max(2, Math.abs(chartY(activePlanOnMarket.entryMin) - chartY(activePlanOnMarket.entryMax)))}
                          fill="var(--fg)"
                          fillOpacity="0.07"
                        />
                      )}
                    </>
                  )}
                  {q?.price &&
                    openMarketPositions.map((pos) => {
                      const winning = (q.price - pos.entry) * (pos.plan.side === 'long' ? 1 : -1) >= 0;
                      return (
                        <rect
                          key={`pnl-band-${pos.id}`}
                          x="0"
                          width={chartPlotW}
                          y={Math.min(chartY(pos.entry), chartY(q.price))}
                          height={Math.abs(chartY(pos.entry) - chartY(q.price))}
                          fill={winning ? 'var(--fin-up)' : 'var(--fin-down)'}
                          fillOpacity="0.07"
                        />
                      );
                    })}
                </g>

                {/* Horizontal Grid & Right Price Axis */}
                {[0, 1, 2, 3, 4].map((i) => {
                  const p = maxP - ((maxP - minP) * i) / 4;
                  const py = chartY(p);
                  return (
                    <g key={i}>
                      <line x1="0" x2={chartPlotW} y1={py} y2={py} stroke={colors.grid ?? 'var(--border)'} strokeWidth="1" />
                      {!labelNear(py) && (
                        <text x={chartPlotW + 10} y={py + 3.5} fill="var(--muted)" fontSize="10" fontFamily="monospace">
                          {numFmt(p)}
                        </text>
                      )}
                    </g>
                  );
                })}

                {/* Volume Section Divider */}
                <line x1="0" x2={chartPlotW} y1="248" y2="248" stroke={colors.grid ?? 'var(--border)'} strokeOpacity="0.6" strokeWidth="1" />

                {/* Candles / Line / Area + Volume */}
                <g clipPath="url(#term-plot-clip)">
                  {chartType !== 'candles' && (
                    <>
                      <path
                        d={
                          rows.map((c, i) => `${i ? 'L' : 'M'}${(i + 0.5) * stepX} ${chartY(c.close)}`).join(' ') +
                          (chartType === 'area' ? ` L${(rows.length - 0.5) * stepX} ${chartPlotBottom} L${stepX * 0.5} ${chartPlotBottom} Z` : '')
                        }
                        fill={chartType === 'area' ? 'var(--chart-area)' : 'none'}
                      />
                      <polyline
                        points={rows.map((c, i) => `${(i + 0.5) * stepX},${chartY(c.close)}`).join(' ')}
                        fill="none"
                        stroke={colors.bull ?? 'var(--fg)'}
                        strokeWidth="1.85"
                        strokeLinejoin="round"
                        strokeLinecap="round"
                      />
                    </>
                  )}

                  {chartType === 'candles' &&
                    rows.map((c, i) => {
                      const cx = (i + 0.5) * stepX;
                      const col = c.close >= c.open ? colors.bull ?? 'var(--chart-bull)' : colors.bear ?? 'var(--chart-bear)';
                      const barW = Math.max(2.5, Math.min(13, stepX * 0.68));
                      return (
                        <g key={c.time} opacity={hoverIdx === i ? 1 : 0.96}>
                          <line
                            x1={cx}
                            x2={cx}
                            y1={chartY(c.high)}
                            y2={chartY(c.low)}
                            stroke={colors.wick ?? col}
                            strokeWidth={hoverIdx === i ? 1.6 : 1.25}
                          />
                          <rect
                            x={cx - barW / 2}
                            width={barW}
                            y={Math.min(chartY(c.open), chartY(c.close))}
                            height={Math.max(2, Math.abs(chartY(c.open) - chartY(c.close)))}
                            rx="1"
                            fill={col}
                          />
                        </g>
                      );
                    })}
                </g>

                {rows.map((c, i) => {
                  const cx = (i + 0.5) * stepX;
                  const col = c.close >= c.open ? colors.bull ?? 'var(--chart-bull)' : colors.bear ?? 'var(--chart-bear)';
                  const barW = Math.max(1.5, Math.min(12, stepX * 0.62));
                  return (
                    <rect
                      key={`vol-${c.time}`}
                      x={cx - barW / 2}
                      width={barW}
                      y={292 - (c.volume / maxVol) * 38}
                      height={(c.volume / maxVol) * 38}
                      rx="1"
                      fill={colors.volume ?? col}
                      opacity="0.34"
                    />
                  );
                })}

                <g pointerEvents="none">
                  {indicator !== 'none' && (
                    <polyline
                      points={averages.flatMap((val, i) => (val === null ? [] : [`${(i + 0.5) * stepX},${chartY(val)}`])).join(' ')}
                      fill="none"
                      stroke="var(--fg)"
                      opacity="0.75"
                      strokeWidth="1.35"
                    />
                  )}

                  {/* Planned Target / Entry / Stop & Open Position Levels */}
                  {placedLevels.filter((level) => level.key !== 'spot').map((l) => (
                    <g key={l.key}>
                      <line
                        x1="0"
                        x2={chartPlotW}
                        y1={l.rawY}
                        y2={l.rawY}
                        stroke={l.color}
                        strokeOpacity={l.dash ? 0.72 : 0.92}
                        strokeWidth={l.width ?? 1.25}
                        strokeDasharray={l.dash}
                      />
                      <text
                        x={chartPlotW + 7}
                        y={l.labelY + 3.5}
                        fill={l.color}
                        fontSize={compactChart ? 9 : 9.5}
                        fontWeight="700"
                        fontFamily="monospace"
                      >
                        {compactChart ? l.label.replace('POS ', '').replace(' ENTRY', '') : l.label} {numFmt(l.price)}
                      </text>
                    </g>
                  ))}

                  {/* Live Spot Price Line & Right-Rail Pill */}
                  {spotLevel && spotLabelY !== undefined && (
                    <g>
                      <line
                        x1="0"
                        x2={chartPlotW}
                        y1={chartY(spotLevel.price)}
                        y2={chartY(spotLevel.price)}
                        stroke="var(--fg)"
                        strokeOpacity="0.45"
                        strokeDasharray="2 3"
                      />
                      <rect
                        x={chartPlotW + 6}
                        y={spotLabelY - 8}
                        width="72"
                        height="16"
                        rx="3"
                        fill="var(--fg)"
                      />
                      <text
                        x={chartPlotW + 11}
                        y={spotLabelY + 3.5}
                        fill="var(--bg)"
                        fontSize="9.5"
                        fontWeight="700"
                        fontFamily="monospace"
                      >
                        {numFmt(spotLevel.price)}
                      </text>
                    </g>
                  )}

                  {/* Actual Entry & Exit Connectors Between Matching Fills */}
                  {(() => {
                    const pairs: React.ReactElement[] = [];
                    const entries = chartFills.filter((f) => f.kind === 'open');
                    entries.forEach((en) => {
                      const ex = chartFills.find((f) => f.positionId === en.positionId && f.kind === 'close');
                      if (ex) {
                        pairs.push(
                          <line
                            key={`path-${en.positionId}`}
                            x1={en.x}
                            y1={en.y}
                            x2={ex.x}
                            y2={ex.y}
                            stroke="var(--fg)"
                            strokeOpacity="0.55"
                            strokeWidth="1.25"
                            strokeDasharray="3 3"
                          />
                        );
                      }
                    });
                    return pairs;
                  })()}

                  {/* Actual Entry & Exit Markers on Candlesticks */}
                  {chartFills.map((f) => {
                    const isEntry = f.kind === 'open';
                    const isLong = f.side === 'long';
                    const arrowUp = (isEntry && isLong) || (!isEntry && !isLong);
                    const color = isEntry
                      ? isLong
                        ? 'var(--fin-up)'
                        : 'var(--fin-down)'
                      : typeof f.pnl === 'number'
                        ? f.pnl >= 0
                          ? 'var(--fin-up)'
                          : 'var(--fin-down)'
                        : 'var(--fg)';
                    const pts = arrowUp
                      ? `${f.x},${f.y - 6} ${f.x - 5},${f.y + 4} ${f.x + 5},${f.y + 4}`
                      : `${f.x},${f.y + 6} ${f.x - 5},${f.y - 4} ${f.x + 5},${f.y - 4}`;
                    const labelY = arrowUp ? Math.min(chartPlotBottom - 6, f.y + 16) : Math.max(chartPlotTop + 11, f.y - 11);

                    return (
                      <g key={f.key}>
                        <circle cx={f.x} cy={f.y} r="10" fill={color} fillOpacity="0.18" />
                        <polygon points={pts} fill={color} stroke="var(--bg)" strokeWidth="1" />
                        <text
                          x={Math.max(36, Math.min(chartPlotW - 36, f.x))}
                          y={labelY}
                          textAnchor="middle"
                          fill={color}
                          fontSize="9.5"
                          fontWeight="700"
                          fontFamily="JetBrains Mono"
                        >
                          {isEntry ? (isLong ? 'BUY' : 'SELL') : 'EXIT'} {numFmt(f.price)}
                        </text>
                      </g>
                    );
                  })}

                  {/* User Drawings */}
                  {!hideDrawings &&
                    marks.map((m, i) => {
                      const a = xAt(m.a.time);
                      const b = xAt(m.b.time);
                      if (m.kind === 'horizontal') {
                        return (
                          <line
                            key={i}
                            x1="0"
                            x2={chartPlotW}
                            y1={chartY(m.a.price)}
                            y2={chartY(m.a.price)}
                            stroke="var(--fg)"
                            strokeWidth="1.25"
                          />
                        );
                      }
                      if (a === null || b === null) return null;
                      if (m.kind === 'fib') {
                        return fib(m.a.price, m.b.price).map((f) => (
                          <g key={f.ratio}>
                            <line
                              x1={Math.min(a, b)}
                              x2={Math.max(a, b)}
                              y1={chartY(f.price)}
                              y2={chartY(f.price)}
                              stroke="var(--fg)"
                              opacity="0.55"
                            />
                            <text
                              x={Math.max(a, b) + 4}
                              y={chartY(f.price) - 3}
                              fill="var(--fg)"
                              fontSize="9"
                              fontFamily="JetBrains Mono"
                            >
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
                      <line x1="0" x2={chartPlotW} y1={chartY(crossPrice)} y2={chartY(crossPrice)} stroke="var(--muted)" strokeDasharray="3 4" />
                      {!labelNear(chartY(crossPrice)) && (
                        <text x={chartPlotW + 10} y={chartY(crossPrice) + 3.5} fill="var(--fg)" fontSize="10" fontFamily="monospace">
                          {numFmt(crossPrice)}
                        </text>
                      )}
                    </>
                  )}
                  {hoverIdx !== null && hoverIdx < rows.length && (
                    <line x1={(hoverIdx + 0.5) * stepX} x2={(hoverIdx + 0.5) * stepX} y1="12" y2="294" stroke="var(--muted)" strokeDasharray="3 4" />
                  )}
                </g>
                {[0, Math.floor(rows.length / 2), rows.length - 1].map((idx, k) => (
                  <text
                    key={k}
                    x={k === 2 ? chartPlotW : idx * stepX}
                    y="314"
                    textAnchor={k === 2 ? 'end' : k === 1 ? 'middle' : 'start'}
                    fill="var(--muted)"
                    fontSize="10"
                    fontFamily="JetBrains Mono"
                  >
                    {new Date(rows[idx].time * 1000).toISOString().slice(5, 16).replace('T', ' ')} UTC
                  </text>
                ))}
              </svg>
            ) : (
              <div className="terminal-chart-empty flex items-center justify-center text-xs text-[var(--muted)]">
                No candles available for this interval.
              </div>
            )}

            {rows.length > 0 && (
              <div className="terminal-chart-footer">
                <span>
                  {offRangeOpenPositions.length > 0
                    ? `Open ${offRangeOpenPositions.map((p) => `${p.plan.side.toUpperCase()} @ ${money(p.entry)}`).join(', ')} outside spot band`
                    : overlayLevels.length > 0
                      ? 'Dashed lines show open / planned levels'
                      : 'Spot candles · UTC'}
                </span>
                <span>{rows.length} candles</span>
              </div>
            )}
          </div>
        </section>
        <section className="terminal-market-strip" ref={marketsSection} tabIndex={-1} aria-label="Market watchlist">
          <div className="terminal-mobile-equity">
            <span>Paper equity</span>
            <strong>{money(v.equity)}</strong>
          </div>
          <div className="terminal-watchlist-heading">
            <h2>Markets</h2>
            <div className="terminal-watchlist-controls">
              <button type="button" className="terminal-watch-favorites" aria-pressed={onlyFavs} onClick={() => setOnlyFavs((current) => !current)}>
                <Star size={14} fill={onlyFavs ? 'currentColor' : 'none'} aria-hidden="true" /> Favorites
              </button>
              <label className="ledger-market-search">
                <Search size={14} aria-hidden="true" />
                <input type="search" aria-label="Search markets" placeholder="Find a market" value={marketQuery} onChange={(event) => setMarketQuery(event.target.value)} />
              </label>
            </div>
          </div>
          <div className="terminal-watchlist-cards">
            {visibleMarkets.map((item) => {
              const quote = freshQuote(live.quotes[item.id], live.now);
              const movement = quote ? spotChange(quote.price, quote.stats?.open) : null;
              const favorite = favorites.includes(item.id);
              return (
                <div className="terminal-market-card" data-selected={market === item.id} key={item.id}>
                  <button type="button" className="terminal-market-select" aria-pressed={market === item.id} onClick={() => {
                    setMarket(item.id);
                    setEntryPrice('');
                    setAckWarnings(false);
                    setSelectedPlanId(committedSimPlans.find(p => p.market === item.id)?.id || '');
                    if (window.matchMedia('(max-width: 800px)').matches) jumpTo('Chart', chartSection.current);
                  }}>
                    <span className="terminal-market-card-heading">
                      <span className="terminal-market-code">{item.id}</span>
                      <span data-direction={movement === null ? undefined : movement >= 0 ? 'up' : 'down'}>
                        {movement === null ? '—' : `${movement >= 0 ? '+' : ''}${movement.toFixed(2)}%`}
                      </span>
                    </span>
                    <strong>{quote ? money(quote.price) : '—'}</strong>
                    <MarketSparkline closes={marketCloses[item.id] ?? []} />
                  </button>
                  <button type="button" className="ledger-market-star" aria-label={'Toggle favorite ' + item.id}
                    aria-pressed={favorite} onClick={() => toggleFav(item.id)}>
                    <Star size={13} fill={favorite ? 'currentColor' : 'none'} aria-hidden="true" />
                  </button>
                </div>
              );
            })}
            {!visibleMarkets.length && <p className="ledger-terminal-muted">No matching markets.</p>}
          </div>
        </section>
      </div>

      <section className="ledger-terminal-ticket space-y-4" ref={ticketSection} tabIndex={-1} aria-label="Trade ticket">
          <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
            <div>
              <h2 className="terminal-ticket-title">Trade ticket · {market}</h2>
              <p className="text-[11px] text-[var(--muted)]">
                Paper trading · Virtual funds only
              </p>
            </div>
            {committedSimPlans.length > 0 && (
            <button
              type="button"
              onClick={onNewPlan}
              className="px-2.5 py-1 text-[11px] border border-[var(--border-strong)] hover:border-[var(--fg)] cursor-pointer"
            >
              + New plan
            </button>
            )}
          </div>

          <p className="text-[11px] text-[var(--muted)]">Mainnet execution planned. No real orders are sent.</p>
          <PaperBalanceControl book={book} onAction={onAction}/>
          <div className="grid grid-cols-2 gap-2 text-xs" role="group" aria-label="Paper order mode"><button type="button" className="cx-pill" aria-pressed={ticketMode==='direct'} onClick={()=>setTicketMode('direct')}>Direct trade</button><button type="button" className="cx-pill" aria-pressed={ticketMode==='commitment'} onClick={()=>setTicketMode('commitment')}>Use commitment</button></div>
          {ticketMode==='direct' ? <DirectPaperTicket book={book} rules={rules} guardVersion={guardVersion} market={market} quote={q} lastObservedPrice={lastObservedPrice} recovery={recovery} busy={busy} onAction={action=>runAction(()=>onAction(action),'Simulated position opened.')}/> : committedSimPlans.length > 0 ? (
            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="text-[11px] text-[var(--muted)]">Committed Setup</span>
                <select
                  value={activePlan?.id ?? ''}
                  onChange={(e) => {
                    const plan = committedSimPlans.find((item) => item.id === e.target.value);
                    if (!plan) return;
                    setMarket(plan.market);
                    setSelectedPlanId(plan.id);
                    setEntryPrice('');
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
                  <div className="terminal-ticket-direction" aria-label={`Committed direction: ${activePlan.side}`}>
                    <span data-active={activePlan.side === 'long'}>Long</span>
                    <span data-active={activePlan.side === 'short'}>Short</span>
                  </div>
                  <dl className="terminal-order-summary">
                    <div><dt>Amount</dt><dd>{activePlan.size} <small>{activePlan.market.split('-')[0]}</small></dd></div>
                    <div><dt>Leverage</dt><dd>{activePlan.leverage}×</dd></div>
                    <div><dt>Stop loss</dt><dd>{numFmt(activePlan.stop)}</dd></div>
                    <div><dt>Take profit</dt><dd>{numFmt(activePlan.target)}</dd></div>
                  </dl>

                  <div className="block space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <span className="text-[12px] text-[var(--muted)]">Simulated Fill Price</span>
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
                      aria-label="Simulated Fill Price"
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
                  </div>

                  <button type="button" className="terminal-entry-preset" disabled={busy || market !== activePlan.market} onClick={() => {
                    setEntryPrice(String(activePlan.entry));
                    setAckWarnings(false);
                  }}>Use planned entry · {numFmt(activePlan.entry)}</button>

                  {/* Live Guard Evaluation: Decision -> Reason -> Next Action */}
                  {(() => {
                    const issuesList = [...(planGuard?.violations || []), ...(planGuard?.unknown || [])];
                    const hasIssues = issuesList.length > 0;
                    const isBlocked = !planGuard?.allowed;
                    const maxRiskCap = (book.equity * rules.maxRiskPct) / 100;
                    const estRisk = ticketMetrics?.risk ?? null;
                    const headline = !hasIssues
                      ? `Ready · Guard (${rules.mode}) passed`
                      : planGuard?.hard
                        ? `Invalid simulated fill · ${issuesList.find(issue => ['Invalid fill price','Price moved outside planned entry tolerance','Fill crosses planned stop or target','Planned risk limit'].includes(issue)) || 'Review commitment'}`
                      : isBlocked
                        ? `Entry blocked · ${planGuard?.violations[0] || 'Rule limit exceeded'}`
                        : rules.mode === 'coach'
                          ? `Warning · Confirm before entry`
                          : `Logged · ${planGuard?.violations[0] || 'Rule breach recorded'}`;
                    const reasonText = !hasIssues
                      ? `Estimated loss at stop (${activePlan.stop}) is ${money(estRisk)} before fees and slippage; per-trade limit ${money(maxRiskCap)}.`
                      : planGuard?.violations.includes('Risk limit') && estRisk !== null
                        ? `Estimated loss at your stop is ${money(estRisk)} before fees and slippage. Your per-trade limit is ${money(maxRiskCap)} (${rules.maxRiskPct}% of ${money(book.equity)}).`
                        : `${issuesList.join(' · ')}. Adjust your plan or limits to continue.`;

                    return (
                      <div
                        className={`border p-2.5 space-y-2 ${
                          isBlocked
                            ? 'border-[var(--fin-down)] bg-[var(--bg)]'
                            : hasIssues
                              ? 'border-[var(--fin-warn)] bg-[var(--bg)]'
                              : 'border-[var(--border)] bg-[var(--bg)]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                          <span
                            className={
                              isBlocked
                                ? 'text-[var(--fin-down)] font-semibold'
                                : hasIssues
                                  ? 'text-[var(--fin-warn)] font-semibold'
                                  : 'text-[var(--fin-up)] font-semibold'
                            }
                          >
                            {headline}
                          </span>
                          <span className="text-[var(--muted)] uppercase">{rules.mode}</span>
                        </div>
                        <p className="text-[11px] text-[var(--muted)] leading-snug">{reasonText}</p>
                        {(() => { const signal=entrySignal(executions,{ id:'', source:'simulation', accountId:activePlan.accountId, market:activePlan.market, size:activePlan.size, openedAt:nowIso() }); const observations=signal ? signalText(signal) : []; return observations.length ? <p className="text-[11px] text-[var(--muted)] leading-snug">Behavioral reminder: {observations.join(' · ')}. Review your plan before increasing exposure.</p> : null; })()}
                        {hasIssues && (
                          <div className="flex flex-wrap items-center gap-3 pt-0.5 text-[11px]">
                            <button
                              type="button"
                              onClick={onNewPlan}
                              className="underline font-medium text-[var(--fg)] cursor-pointer"
                            >
                              Edit position size
                            </button>
                            <details className="inline">
                              <summary className="cursor-pointer text-[var(--muted)] hover:text-[var(--fg)]">
                                View calculation
                              </summary>
                              <div className="mt-1.5 p-2 border border-[var(--border)] font-mono text-[11px] text-[var(--muted)] space-y-0.5">
                                <div>
                                  |Entry ({Number(entryPrice) > 0 ? entryPrice : activePlan.entry}) − Stop ({activePlan.stop})| × {activePlan.size} = {money(estRisk)}
                                </div>
                                <div>
                                  Per-trade cap: {rules.maxRiskPct}% × {money(book.equity)} = {money(maxRiskCap)}
                                </div>
                              </div>
                            </details>
                          </div>
                        )}
                        {hasIssues && !planGuard?.hard && rules.mode === 'coach' && (
                          <label className="flex items-center gap-2 pt-1 text-[11px] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={ackWarnings}
                              onChange={(e) => setAckWarnings(e.target.checked)}
                            />
                            <span>Acknowledge warning and proceed</span>
                          </label>
                        )}
                      </div>
                    );
                  })()}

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
                    disabled={busy || recovery || market !== activePlan.market || Boolean(planGuard?.hard) || (rules.mode === 'coach' && !planGuard?.allowed)}
                    onClick={() =>
                      void runAction(
                        () =>
                          onAction({
                            type: 'open',
                            planId: activePlan.id,
                            id: crypto.randomUUID(),
                            price: Number(entryPrice) > 0 ? Number(entryPrice) : activePlan.entry,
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
                    className="terminal-ticket-primary w-full py-2.5 bg-[var(--accent)] text-[var(--accent-fg)] font-medium disabled:opacity-40 hover:opacity-90 transition-opacity cursor-pointer"
                  >
                    {planGuard?.hard ? 'Adjust fill to match commitment' : planGuard?.allowed
                      ? 'Open paper position'
                      : 'Acknowledge & open position'}
                  </button>
                  {ticketMetrics && (
                    <dl className="terminal-ticket-estimates">
                      <div><dt>Notional</dt><dd>{money(Number(entryPrice || activePlan.entry) * activePlan.size)}</dd></div>
                      <div><dt>Est. margin</dt><dd>{money(ticketMetrics.margin)}</dd></div>
                      <div><dt>Risk at stop</dt><dd>{money(ticketMetrics.risk)}</dd></div>
                      <div><dt>Reward / risk</dt><dd>{ticketMetrics.ratio.toFixed(2)}R</dd></div>
                    </dl>
                  )}
                </>
              )}
            </div>
          ) : (
            <div className="py-4 border-y border-[var(--border)] text-center space-y-3">
              <p className="text-xs text-[var(--muted)]">
                No committed plan active yet. Use Direct trade above to execute right away, or create a plan first.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setTicketMode('direct')}
                  className="terminal-ticket-primary py-2 bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-medium cursor-pointer"
                >
                  Use Direct trade
                </button>
                <button
                  type="button"
                  onClick={onNewPlan}
                  className="py-2 rounded-lg border border-[var(--border-strong)] text-xs font-medium hover:border-[var(--fg)] cursor-pointer"
                >
                  Create plan
                </button>
              </div>
            </div>
          )}

          <div className="space-y-0">
            {usedPlans.length > 0 && (
              <details className="cx-details terminal-more text-xs">
                <summary>
                  <span>More · Recommit prior setup</span>
                  <span className="cx-k">{usedPlans.length} saved</span>
                </summary>
                <div className="space-y-2.5">
                  <select
                    value={reuseId || usedPlans.at(-1)?.id || ''}
                    onChange={(e) => setReuseId(e.target.value)}
                    className="cx-select font-mono text-[11px]"
                  >
                    {usedPlans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.market} · {p.side} · {p.entry}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      const p = usedPlans.find((x) => x.id === reuseId) || usedPlans.at(-1);
                      if (p) {
                        void runAction(async () => {
                          const newId = await onRecommit(p);
                          setMarket(p.market);
                          setSelectedPlanId(newId);
                        }, 'New independent plan committed.');
                      }
                    }}
                    className="w-full py-2 border border-[var(--border)] rounded-md text-xs font-medium hover:border-[var(--fg)] cursor-pointer"
                  >
                    Recommit setup
                  </button>
                </div>
              </details>
            )}

            {/* Collapsible Standalone Sizing Calculator */}
            <details className="cx-details terminal-more text-xs">
              <summary>
                <span>More · Position sizing calculator</span>
                <span className="cx-k">Risk &amp; R/R</span>
              </summary>
              <div className="space-y-3">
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
                    className="w-full py-1.5 border border-[var(--border)] rounded-md text-[11px] hover:border-[var(--fg)] cursor-pointer"
                  >
                    Copy committed setup
                  </button>
                )}
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="space-y-1">
                    <span className="text-[11px] text-[var(--muted)]">Side</span>
                    <select
                      value={calc.side}
                      onChange={(e) => setCalc({ ...calc, side: e.target.value as 'long' | 'short' })}
                      className="cx-select text-xs"
                    >
                      <option value="long">Long</option>
                      <option value="short">Short</option>
                    </select>
                  </label>
                  {(['entry', 'stop', 'target', 'quantity', 'leverage'] as const).map((k) => (
                    <label key={k} className="space-y-1">
                      <span className="text-[11px] text-[var(--muted)] capitalize">{k}</span>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={calc[k]}
                        onChange={(e) => setCalc({ ...calc, [k]: e.target.value })}
                        className="cx-input font-mono text-xs"
                      />
                    </label>
                  ))}
                </div>
                <div className="flex gap-1.5">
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
                      className="flex-1 py-1.5 border border-[var(--border)] rounded-md font-mono text-[11px] hover:border-[var(--fg)] disabled:opacity-40 cursor-pointer"
                    >
                      {pct}%
                    </button>
                  ))}
                </div>
                {calcEstimate && (
                  <div className="grid grid-cols-2 gap-2 font-mono text-[11px] border-y border-[var(--border)] py-2.5">
                    <div>Margin: {money(calcEstimate.margin)}</div>
                    <div>R/R: {calcEstimate.ratio.toFixed(2)}R</div>
                    <div className="text-[var(--fin-down)]">Risk: {money(calcEstimate.risk)}</div>
                    <div className="text-[var(--fin-up)]">Reward: {money(calcEstimate.reward)}</div>
                  </div>
                )}
              </div>
            </details>
          </div>

          {ticketMsg && (
            <div role="status" className="text-[11px] font-mono border border-[var(--border)] bg-[var(--bg)] p-2">
              {ticketMsg}
            </div>
          )}

          <div className="pt-2 border-t border-[var(--border)] flex items-center justify-between text-[11px]">
            <button type="button" onClick={onLantern} className="underline text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer">
              Lantern Coaching ↗
            </button>
            <span className="text-[var(--muted)]">Paper · fees, funding & liquidation not modeled</span>
          </div>
        </section>

      </div>

      {/* Collapsible Bottom Positions / History / Assets Dock */}
      <section className="ledger-glass ledger-terminal-dock" ref={dockSection} tabIndex={-1} aria-label="Trading activity">
        <div className="px-4 py-2.5 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="Account dock">
            {([
              ['positions', `Positions (${openPositions.length})`],
              ['history', `Executions (${book.events.length})`],
              ['assets', 'Account'],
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
            aria-expanded={!dockCollapsed}
          >
            {dockCollapsed ? 'Expand' : 'Collapse'}
          </button>
        </div>

        {!dockCollapsed && (
          <div className="p-4">
            {dockTab === 'positions' && (
              <>
                <p className="text-[11px] text-[var(--muted)] mb-3">
                  Closing or reducing an open position immediately updates your realized balance and releases reserved margin.
                </p>
                {!openPositions.length ? (
                  <p className="text-xs text-[var(--muted)] py-3">No open positions yet.</p>
                ) : (
                  <div className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
                    {openPositions.map((p) => {
                      const pv = positionValue(p, live.quotes, live.now);
                      const mk = positionMark(p);
                      const markPrice = pv?.mark ?? mk.price;
                      const uPnl = pv?.pnl ?? (markPrice - p.entry) * p.remaining * (p.plan.side === 'long' ? 1 : -1);
                      const inp = reductions[p.id] || {};
                      const exitVal = inp.price ?? String(markPrice);
                      const qtyVal = inp.quantity ?? String(p.remaining);
                      const updateRed = (vals: { price?: string; quantity?: string }) =>
                        setReductions((old) => ({ ...old, [p.id]: { ...old[p.id], ...vals } }));

                      return (
                        <div key={p.id} className="py-3 space-y-2.5">
                          <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 items-center text-xs">
                            <div>
                              <span className="font-semibold">{p.plan.market}</span>{' '}
                              <span
                                className={`font-mono text-[11px] uppercase font-semibold ${
                                  p.plan.side === 'long' ? 'text-[var(--fin-up)]' : 'text-[var(--fin-down)]'
                                }`}
                              >
                                {p.plan.side} · {p.plan.leverage}×
                              </span>
                            </div>
                            <div className="font-mono">Qty {p.remaining}</div>
                            <div className="font-mono">Entry {money(p.entry)}</div>
                            <div className="font-mono">
                              Mark {money(markPrice)}
                              {!pv && <span className="text-[10px] text-[var(--muted)] ml-1">(est)</span>}
                            </div>
                            <div
                              className={`font-mono font-semibold ${
                                uPnl > 0
                                  ? 'text-[var(--fin-up)]'
                                  : uPnl < 0
                                    ? 'text-[var(--fin-down)]'
                                    : ''
                              }`}
                            >
                              {uPnl > 0 ? '+' : uPnl < 0 ? '−' : ''}
                              {money(Math.abs(uPnl))}
                            </div>
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                disabled={busy || !(markPrice > 0)}
                                onClick={() =>
                                  void runAction(
                                    () =>
                                      onAction({
                                        type: 'reduce',
                                        id: p.id,
                                        price: markPrice,
                                        quantity: 'all',
                                        at: nowIso(),
                                      }),
                                    `Position closed @ ${money(markPrice)}. Realized balance updated.`
                                  )
                                }
                                className="px-3 py-1.5 rounded-md bg-[var(--accent)] text-[var(--accent-fg)] text-[11px] font-semibold disabled:opacity-40 cursor-pointer"
                              >
                                Close @ Mark
                              </button>
                            </div>
                          </div>

                          <details className="text-xs">
                            <summary className="cursor-pointer text-[11px] text-[var(--muted)] hover:text-[var(--fg)] w-fit">
                              Partial reduce or custom exit price
                            </summary>
                            <div className="pt-2.5 flex flex-wrap items-end gap-3 text-xs">
                              <label className="space-y-1">
                                <span className="text-[11px] text-[var(--muted)]">Simulated Exit Price</span>
                                <input
                                  type="number"
                                  min="0"
                                  step="any"
                                  value={exitVal}
                                  onChange={(e) => updateRed({ price: e.target.value })}
                                  className="cx-input block w-36 font-mono"
                                />
                              </label>
                              <button
                                type="button"
                                disabled={!freshQuote(live.quotes[p.plan.market], live.now)}
                                onClick={() => {
                                  const fq = freshQuote(live.quotes[p.plan.market], live.now);
                                  if (fq) updateRed({ price: String(fq.price) });
                                }}
                                className="px-3 py-2 rounded-md border border-[var(--border)] text-[11px] cursor-pointer"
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
                                  className="cx-input block w-28 font-mono"
                                />
                              </label>
                              <div className="flex gap-1">
                                {[25, 50, 75, 100].map((pct) => (
                                  <button
                                    key={pct}
                                    type="button"
                                    onClick={() => updateRed({ quantity: String((p.remaining * pct) / 100) })}
                                    className="px-2 py-1.5 rounded border border-[var(--border)] font-mono text-[11px] cursor-pointer"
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
                                    'Position reduced. Balance updated.'
                                  )
                                }
                                className="px-3 py-2 rounded-md bg-[var(--accent)] text-[var(--accent-fg)] font-medium disabled:opacity-40 cursor-pointer"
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
                                    'Position closed. Realized balance updated.'
                                  )
                                }
                                className="px-3 py-2 rounded-md border border-[var(--border-strong)] font-medium hover:border-[var(--fg)] cursor-pointer"
                              >
                                Close 100%
                              </button>
                            </div>
                          </details>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}

            {dockTab === 'history' && (
              <div className="space-y-3">
                <p className="text-xs text-[var(--muted)]">Simulated paper fills</p>
                {!book.events.length ? (
                  <p className="text-xs text-[var(--muted)]">No trades recorded yet.</p>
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
                          <th scope="col" className="py-2 text-right"><span className="sr-only">Review</span></th>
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
                              <td className="py-2 pl-3 text-right">
                                {ev.kind === 'close' && executions.some((item) => item.id === ev.position && item.source === 'simulation') && (
                                  <button type="button" className="underline underline-offset-2" onClick={() => onReplay(ev.position)}>
                                    Replay
                                  </button>
                                )}
                              </td>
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
                  ['Est. Equity', money(effectiveEquity)],
                  ['Reserved Margin', money(v.used)],
                  ['Available Margin', money(effectiveAvailable)],
                ].map(([label, val]) => (
                  <div key={label} className="border-t border-[var(--border)] pt-3">
                    <div className="font-sans text-[11px] text-[var(--muted)]">{label}</div>
                    <div className="text-sm font-semibold mt-1">{val}</div>
                  </div>
                ))}
              </div>
            )}

          </div>
        )}
      </section>
        {showDepth && (
          <section className="ledger-glass ledger-terminal-depth flex flex-col">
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
                  Paper fills ({book.events.filter(e => book.positions.some(p => p.id === e.position && p.plan.market === market)).length})
                </button>
              </div>
              {bookTab === 'depth' && (
                <div className="flex gap-1 text-[11px] font-mono">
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
                <label className="flex items-center justify-between gap-2 text-[11px] text-[var(--muted)]">Reference venue<select aria-label="Order book venue" className="cx-select" value={depthVenue} onChange={e=>setDepthVenue(e.target.value === 'phoenix' ? 'phoenix' : 'coinbase')}><option value="phoenix">Phoenix perps</option><option value="coinbase">Coinbase spot</option></select></label>
                <div className="text-[11px] text-[var(--muted)]">Reference only · chart and paper fills use spot prices</div>
                <div className="grid grid-cols-3 text-[11px] text-[var(--muted)] pb-1 border-b border-[var(--border)]">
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
                      <span>{depthSpread !== null ? `${depthSpread.toFixed(3)}%` : '—'}</span>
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
                    <div className="pt-2 text-[11px] font-sans text-[var(--muted)]">
                      {currentBook.source ?? 'Coinbase Exchange spot L2'} · Updated {new Date(currentBook.observedAt).toLocaleTimeString()}{currentBook.slot !== undefined ? ` · slot ${currentBook.slot}` : ''}
                    </div>
                  </>
                ) : (
                  <div className="py-6 text-center space-y-2">
                    <div className="text-[var(--muted)] font-sans">{depthError || 'Waiting for reference order book…'}</div>
                    {depthVenue === 'coinbase' && bestBid && bestAsk && (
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
                {book.events.some(e => book.positions.some(p => p.id === e.position && p.plan.market === market)) ? (
                  book.events
                    .filter(e => book.positions.some(p => p.id === e.position && p.plan.market === market))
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

      <nav className="terminal-mobile-nav" aria-label="Terminal shortcuts">
        {([
          ['Chart', ChartCandlestick, chartSection],
          ['Markets', LayoutGrid, marketsSection],
          ['Trade ticket', ClipboardList, ticketSection],
          ['Positions', Layers, dockSection],
        ] as const).map(([label, Icon, section]) => (
          <button key={label} type="button" aria-pressed={mobileSection === label} onClick={() => {
            if (label === 'Positions') {
              setDockTab('positions');
              setDockCollapsed(false);
            }
            jumpTo(label, section.current);
          }}>
            <Icon size={17} aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}
      </nav>
      {renderLantern?.(terminalCoachContext(market,book,rules,recovery,ticketMode==='commitment'?activePlan:undefined,ticketMode==='commitment'?planGuard:null,entryPrice))}
    </div>
  );
}
