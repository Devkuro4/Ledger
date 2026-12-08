import React, { useMemo, useState } from 'react';
import type { Workspace } from '../workspace';
import type { Paper } from '../paper';
import { reports, summary } from '../workspace';
import { useLivePrices } from '../live-prices';
import { valuation, freshQuote, positionValue } from '../valuation';
import { balanceHistory, equityWindow, type EquityRange } from './overview-history';
import './overview.css';
import { WorkspaceButton } from './WorkspaceButton';
import { ArrowUpRight, ShieldCheck, CirclePause, Plus, Check, Minus } from 'lucide-react';
import { intelligence } from '../intelligence';
import { freshGuard } from '../guard-model';
import { spotChange } from '../market-ribbon-model';
import { planState } from '../commit-model';

const MARKETS = [
  { id: 'SOL-PERP', symbol: 'SOL', name: 'Solana' },
  { id: 'BTC-PERP', symbol: 'BTC', name: 'Bitcoin' },
  { id: 'ETH-PERP', symbol: 'ETH', name: 'Ethereum' },
];

const RANGES = [
  { id: '1W', label: '1W' },
  { id: '1D', label: '1D' },
  { id: '1M', label: '1M' },
  { id: 'All', label: 'All' },
] as const;

const moneyFmt = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const compactPrice = (n: number) =>
  n >= 1000
    ? n.toLocaleString('en-US', { maximumFractionDigits: 0 })
    : n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const compactLevel = (n: number) =>
  n >= 10000
    ? `${(n / 1000).toFixed(1)}k`
    : n >= 1000
      ? n.toLocaleString('en-US', { maximumFractionDigits: 0 })
      : String(Number(n.toFixed(2)));

const ILLUSTRATIVE_WAVE =
  'M0 250 C120 240 180 190 300 205 S470 150 560 160 S760 90 860 105 S1000 45 1092 30';

function buildSmoothCurve(points: { time: number; value: number }[]): { area: string; line: string; lastY: number; isFlat: boolean } {
  let min = Infinity, max = -Infinity;
  for (const point of points) {
    min = Math.min(min, point.value);
    max = Math.max(max, point.value);
  }
  if (points.length === 1 || max - min < 0.01) {
    return {
      area: `${ILLUSTRATIVE_WAVE} V320 H0 Z`,
      line: ILLUSTRATIVE_WAVE,
      lastY: 30,
      isFlat: true,
    };
  }
  const span = Math.max(max - min, 1);
  const from = points[0].time;
  const duration = Math.max(1, points[points.length - 1].time - from);
  const coords = points.map(({ time, value }) => ({
    x: (time - from) * 1092 / duration,
    y: 30 + ((max - value) / span) * 210,
  }));

  let line = `M${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
  for (let i = 0; i < coords.length - 1; i++) {
    const left = coords[i], right = coords[i + 1];
    const middle = ((left.x + right.x) / 2).toFixed(1);
    line += ` C${middle} ${left.y.toFixed(1)} ${middle} ${right.y.toFixed(1)} ${right.x.toFixed(1)} ${right.y.toFixed(1)}`;
  }
  const lastY = coords[coords.length - 1].y;
  const area = `${line} V320 H0 Z`;
  return { area, line, lastY, isFlat: false };
}

function relativeDayLabel(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return 'Recent';
  const now = new Date();
  const d = new Date(ts);
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diffDays = Math.round((todayStart - dayStart) / 86400000);
  if (diffDays <= 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  return d.toLocaleDateString('en-US', { weekday: 'short' });
}

export function OverviewPage({
  w,
  paper,
  onPage,
  onSelectMarket,
  onReview,
  onStartPractice,
}: {
  w: Workspace;
  paper: Paper;
  onPage: (p: string) => void;
  onSelectMarket?: (m: string) => void;
  onReview: (id: string) => void;
  onStartPractice?: () => void;
}) {
  const live = useLivePrices();
  const v = valuation(paper, live.quotes, live.now);
  const stats = summary(w);
  const intel = intelligence(w);
  const guard = w.guardState ?? freshGuard();
  const [scoreOpen, setScoreOpen] = useState(false);
  const [activeRange, setActiveRange] = useState<EquityRange>('1W');
  const [view, setView] = useState<'Commitments' | 'Executions' | 'Exposure'>('Commitments');
  const history = useMemo(() => balanceHistory(paper), [paper]);
  const points = useMemo(() => equityWindow(history, activeRange, live.now, v.equity),
    [history, activeRange, live.now, v.equity]);
  const curve = useMemo(() => buildSmoothCurve(points), [points]);
  const currentEquity = v.equity ?? v.balance;
  const deltaVal = currentEquity - points[0].value;
  const deltaSign = deltaVal >= 0 ? '+' : '−';
  const deltaPeriodLabel = { '1D': 'past day', '1W': 'past week', '1M': 'past month', All: 'all time' }[activeRange];


  const exposureSpheres = useMemo(() => {
    const openPositions = paper.positions.filter((p) => p.status === 'open');
    const bySymbol = new Map<string, number>();
    for (const pos of openPositions) {
      const sym = pos.plan.market.replace(/-PERP$/i, '').toUpperCase();
      const pv = positionValue(pos, live.quotes, live.now);
      const notional = Math.max(0, (pv?.mark ?? pos.entry) * pos.remaining);
      bySymbol.set(sym, (bySymbol.get(sym) ?? 0) + notional);
    }
    const entries = Array.from(bySymbol.entries()).sort((a, b) => b[1] - a[1]);
    const total = entries.reduce((acc, [, val]) => acc + val, 0) || 1;
    return entries.slice(0, 3).map(([sym, val]) => ({
      symbol: sym,
      pct: Math.round((val / total) * 100),
      market: `${sym}-PERP`,
    }));
  }, [paper.positions, live.quotes, live.now]);

  const commitmentRows = useMemo(() => {
    return w.plans
      .map(plan => ({plan, state: planState(plan, w.plans, w.executions, paper.positions, live.now)}))
      .filter(({state}) => state === 'committed' || state === 'matched')
      .sort((a,b) => Date.parse(b.plan.committedAt) - Date.parse(a.plan.committedAt))
      .slice(0,3)
      .map(({plan,state}) => ({plan, badge: state === 'matched' ? 'Open' : 'Committed'}));
  }, [w.plans, w.executions, paper.positions, live.now]);

  const recentReports = useMemo(() => reports(w)
    .sort((a,b) => Date.parse(b.execution.closedAt ?? b.execution.openedAt) - Date.parse(a.execution.closedAt ?? a.execution.openedAt))
    .slice(0,3), [w]);

  const openMarket = (marketId: string) => {
    onSelectMarket?.(marketId);
    onPage('Trade');
  };

  const pauseActive = w.recovery.active;
  const guardLocked = guard.lockedUntil > live.now;
  const entryStatus = pauseActive ? 'entries paused' : guardLocked ? 'locked' : 'open';
  const guardModeText = guard.rules.mode.charAt(0).toUpperCase() + guard.rules.mode.slice(1);

  return (
    <div className="calm-overview">
      <header className="calm-page-heading"><div><span className="cx-k">You vs. you.</span><h1>Overview</h1></div><WorkspaceButton className="calm-command" onClick={() => onPage('Commit')}><Plus size={16} /> New commitment</WorkspaceButton></header>
      <section className="calm-markets" aria-label="Market watch"><span className="calm-markets-label">Market watch</span><div>{MARKETS.map(({id,symbol}) => {const quote=freshQuote(live.quotes[id],live.now); const chg=quote ? spotChange(quote.price,quote.stats?.open) : null;return <WorkspaceButton key={id} onClick={() => openMarket(id)}><span>{symbol}</span><b className="cx-m">{quote ? compactPrice(quote.price) : '—'}</b><small>{chg === null ? 'Unavailable' : `${chg >= 0 ? '+' : '−'}${Math.abs(chg).toFixed(1)}%`}</small><ArrowUpRight size={14}/></WorkspaceButton>;})}</div></section>
      <section className="calm-performance" aria-label="Performance and discipline">
        <div className="calm-equity">
          <span className="cx-k">{v.equity === null ? 'Realized paper balance' : 'Paper equity'}</span>
          <div className="calm-equity-value cx-m">{moneyFmt.format(currentEquity)}</div>
          <p className="calm-equity-change cx-m">{deltaSign}{moneyFmt.format(Math.abs(deltaVal))} <span>{deltaPeriodLabel}</span></p>
          {v.equity === null && <p className="calm-feed-status">Awaiting fresh position prices</p>}
          <div className="calm-range" aria-label="Equity period">{RANGES.map(r => <WorkspaceButton key={r.id} aria-pressed={activeRange === r.id} onClick={() => setActiveRange(r.id)}>{r.label}</WorkspaceButton>)}</div>
          <div className="calm-equity-chart">
            <svg viewBox="0 0 1100 320" preserveAspectRatio="none" role="img" aria-label={curve.isFlat ? 'Unchanged equity — illustrative curve' : 'Equity history for selected period'}>
              <defs><linearGradient id="calm-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--foreground)" stopOpacity=".09"/><stop offset="1" stopColor="var(--foreground)" stopOpacity="0"/></linearGradient></defs>
              {[80,160,240].map(y => <line key={y} x1="0" x2="1100" y1={y} y2={y} stroke="var(--line)" strokeDasharray="2 8" />)}
              <path d={curve.area} fill="url(#calm-fill)"/><path d={curve.line} fill="none" stroke="var(--foreground)" strokeWidth="2" vectorEffect="non-scaling-stroke"/>
            </svg>
            {curve.isFlat && <span className="calm-feed-status">Equity unchanged · illustrative curve</span>}
          </div>
        </div>
        <div className="calm-discipline">
          <span className="cx-k">Discipline</span>
          <WorkspaceButton className="calm-discipline-ring" aria-expanded={scoreOpen} aria-controls="discipline-details" aria-label={`${stats.score === null ? 'No discipline score yet' : `Discipline ${stats.score} out of 100`}. ${scoreOpen ? 'Hide' : 'Show'} breakdown`} onClick={() => setScoreOpen(v => !v)}>
            <svg viewBox="0 0 200 200" aria-hidden="true">
              {Array.from({length:40},(_,i) => <line key={i} x1="100" x2="100" y1="12" y2="24" transform={`rotate(${i*9} 100 100)`} stroke={stats.score !== null && i < stats.score/2.5 ? 'var(--foreground)' : 'var(--line)'} strokeWidth="3" strokeLinecap="round"/>)}
            </svg><div><strong className="cx-m">{stats.score ?? '—'}</strong><span>{stats.score === null ? 'No score' : '/ 100'}</span></div>
          </WorkspaceButton>
          <div className="calm-score-meta"><span>{stats.score === null ? 'Awaiting assessable trades' : stats.provisional ? 'Provisional score' : 'Recorded evidence'}</span><WorkspaceButton className="calm-score-link" aria-expanded={scoreOpen} aria-controls="discipline-details" onClick={() => setScoreOpen(v => !v)}>{scoreOpen ? 'Hide breakdown' : 'View breakdown'} <ArrowUpRight size={12}/></WorkspaceButton></div>
          <div className="calm-streak"><span><b>{intel.streak}</b> eligible trade streak</span><small>Best: {intel.best} · fully adherent trades</small></div>
          <WorkspaceButton className="calm-guard" onClick={() => onPage(pauseActive ? 'Eclipse' : 'Guard')}>{pauseActive ? <CirclePause size={16}/> : <ShieldCheck size={16}/>}<span>Guard · {guardModeText} · {entryStatus}</span><ArrowUpRight size={13}/></WorkspaceButton>
          <div id="discipline-details" className="calm-score-details" hidden={!scoreOpen}>
            <strong>Score breakdown</strong>
            <p>Average of assessable trade scores, including recorded violations. Unknown checks are not counted as passes or failures. Profit does not determine discipline.</p>
            <dl><div><dt>Non-provisional scored</dt><dd>{stats.assessed}</dd></div><div><dt>Provisional</dt><dd>{stats.provisional}</dd></div><div><dt>Not scored</dt><dd>{Math.max(0,stats.unresolved-stats.provisional)}</dd></div></dl>
            {intel.dimensions.map(d => <div className="calm-score-dimension" key={d.name}><span>{d.name}<small>{d.count} known checks</small></span><b>{d.score === null ? 'Unknown' : `${d.score}%`}</b></div>)}
            <p>Check percentages are evidence summaries, not equal-weight components of the overall score. Only fully adherent eligible trades advance the streak.</p>
            <WorkspaceButton className="calm-score-link" onClick={() => onPage('Mirror')}>Review individual trades <ArrowUpRight size={12}/></WorkspaceButton>
          </div>
        </div>
      </section>
      <section className="calm-review" aria-label="Workspace activity">
        <div className="calm-review-header"><div role="tablist" aria-label="Activity views">{(['Commitments','Executions','Exposure'] as const).map(item => <WorkspaceButton key={item} id={`tab-${item}`} role="tab" aria-selected={view === item} aria-controls={`panel-${item}`} onClick={() => setView(item)}>{item}</WorkspaceButton>)}</div><WorkspaceButton className="calm-link" onClick={() => onPage(view === 'Commitments' ? 'Commit' : view === 'Executions' ? 'Mirror' : 'Trade')} title={`Open ${view}`}><ArrowUpRight size={18}/></WorkspaceButton></div>
        <div className="calm-review-panel" id={`panel-${view}`} role="tabpanel" aria-labelledby={`tab-${view}`}>
          {view === 'Commitments' && <div className="calm-plan-grid" aria-label="Active commitments">{commitmentRows.length ? commitmentRows.map(({plan,badge}) => <WorkspaceButton key={plan.id} className="calm-plan" onClick={() => onPage('Commit')}><div className="calm-plan-heading"><strong>{plan.market}</strong><span>{plan.side === 'long' ? 'Long' : 'Short'} · {badge}</span></div><div className="calm-plan-path" aria-hidden="true"><i/><span/><i/><span/><i/></div><div className="calm-plan-levels"><span><small>Stop</small><b className="cx-m">{compactLevel(plan.stop)}</b></span><span><small>Entry</small><b className="cx-m">{compactLevel(plan.entry)}</b></span><span><small>Target</small><b className="cx-m">{compactLevel(plan.target)}</b></span></div></WorkspaceButton>) : <p className="calm-empty">No active commitments</p>}</div>}
          {view === 'Executions' && <div className="calm-execution-list" aria-label="Recent executions">{recentReports.length ? recentReports.map(({execution,result}) => <WorkspaceButton key={execution.id} className="calm-execution" onClick={() => onReview(execution.id)}><span><strong>{execution.market}</strong><small>{relativeDayLabel(execution.closedAt ?? execution.openedAt)}</small></span><span className="calm-check-strip">{(result?.checks ?? []).map((check,i) => <span key={i} data-state={check.status} title={`${check.status}`} aria-label={`Check ${i+1}: ${check.status}`}>{check.status === 'pass' ? <Check size={14}/> : <Minus size={14}/>}</span>)}</span><b className="cx-m">{result?.checks.length ? `${result.checks.filter(c => c.status === 'pass').length} / ${result.checks.length}` : '—'}</b><ArrowUpRight size={14}/></WorkspaceButton>) : <div className="calm-empty">No trades recorded yet.{onStartPractice && <WorkspaceButton className="calm-link" onClick={onStartPractice}>Try a practice trade</WorkspaceButton>}</div>}</div>}
          {view === 'Exposure' && <div className="calm-exposure"><div className="calm-allocation" role="img" aria-label={exposureSpheres.map(s => `${s.symbol} ${s.pct}%`).join(', ') || 'No open positions'}>{exposureSpheres.map((s,i) => <span key={s.symbol} data-tone={i} style={{flexGrow:s.pct}} />)}</div><div className="calm-allocation-labels">{exposureSpheres.map((s,i) => <WorkspaceButton key={s.symbol} onClick={() => openMarket(s.market)}><i data-tone={i}/><span>{s.symbol}</span><b className="cx-m">{s.pct}%</b><ArrowUpRight size={14}/></WorkspaceButton>)}</div>{!exposureSpheres.length && <p className="calm-empty">No open positions</p>}</div>}
        </div>
      </section>
    </div>
  );
}
