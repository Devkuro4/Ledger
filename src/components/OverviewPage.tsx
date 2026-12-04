import './concept.css';
import React, { useMemo, useState } from 'react';
import { ArrowRight, ArrowUpRight, ChevronDown, Plus, ShieldCheck, Sparkles } from 'lucide-react';
import type { Workspace } from '../workspace';
import type { Paper } from '../paper';
import { summary, reports } from '../workspace';
import { useLivePrices } from '../live-prices';
import { valuation, freshQuote, positionValue } from '../valuation';
import { equitySeries } from '../appearance-model';
import { intelligence } from '../intelligence';
import { freshGuard } from '../guard-model';
import { spotChange } from '../market-ribbon-model';
import { planState } from '../commit-model';
type AllocationNode = {
  id: string;
  label: string;
  value: number;
  sharePct: number;
  detail: string;
};

const MARKETS = [
  { id: 'SOL-PERP', symbol: 'SOL', name: 'Solana', tone: 'sol' },
  { id: 'BTC-PERP', symbol: 'BTC', name: 'Bitcoin', tone: 'btc' },
  { id: 'ETH-PERP', symbol: 'ETH', name: 'Ethereum', tone: 'eth' },
];

const VIEWS = ['Markets', 'Plans', 'Executions'] as const;
const DAY = 86400000;
const OV_RANGES = [
  { key: '1W', label: '1W', ms: 7 * DAY, phrase: 'in the last 7 days' },
  { key: '1D', label: '1D', ms: DAY, phrase: 'in the last 24 hours' },
  { key: '1M', label: '1M', ms: 30 * DAY, phrase: 'in the last 30 days' },
  { key: 'All', label: 'All', ms: null as number | null, phrase: 'all time' },
] as const;
const compact = (n: number) => n >= 10000 ? `${+(n / 1000).toFixed(1)}k` : n.toLocaleString('en-US', { maximumFractionDigits: 2 });
function dayLabel(iso: string, now: number) {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return '';
  const startOf = (ms: number) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const diff = Math.round((startOf(now) - startOf(t)) / DAY);
  if (diff <= 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  if (diff < 7) return new Date(t).toLocaleDateString('en-US', { weekday: 'short' });
  return new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}
const moneyFormat = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const money = (value?: number | null) => value == null ? '—' : moneyFormat.format(value);
const changeColor = (value?: number | null) =>
  value == null ? '' : value > 0 ? 'text-[var(--fin-up)]' : value < 0 ? 'text-[var(--fin-down)]' : '';

export function OverviewPage({
  w,
  paper,
  onPage,
  onSelectMarket,
}: {
  w: Workspace;
  paper: Paper;
  onPage: (p: string) => void;
  onSelectMarket?: (m: string) => void;
}) {
  const live = useLivePrices();
  const v = valuation(paper, live.quotes, live.now);
  const stats = summary(w);
  const intel = intelligence(w);
  const guard = w.guardState ?? freshGuard();

  const [view, setView] = useState<(typeof VIEWS)[number]>('Markets');
  const [rangeCount, setRangeCount] = useState(0);
  const [selectedAllocId, setSelectedAllocId] = useState<string | null>(null);
  const [ovRange, setOvRange] = useState<(typeof OV_RANGES)[number]['key']>('1W');

  const allPoints = equitySeries(paper);
  const points = rangeCount ? allPoints.slice(-rangeCount - 1) : allPoints;
  const min = Math.min(...points.map((p) => p.value));
  const max = Math.max(...points.map((p) => p.value));
  const range = Math.max(max - min, 1);
  const y = (n: number) => 20 + ((max - n) / range) * 168;
  const path = points
    .map((p, i) => `${i ? 'L' : 'M'}${48 + (i * 680) / Math.max(1, points.length - 1)} ${y(p.value)}`)
    .join(' ');

  const activeCommitments = w.plans.filter(
    (p) => planState(p, w.plans, w.executions, paper.positions) === 'committed'
  );
  const recentExecutions = w.executions.slice(-5).reverse();

  const allocationNodes: AllocationNode[] = useMemo(() => {
    const nodes: AllocationNode[] = [];
    const avail = Math.max(0, v.available ?? v.balance);
    if (avail > 0) {
      nodes.push({
        id: 'available',
        label: 'Available Margin',
        value: avail,
        sharePct: 0,
        detail: 'Unallocated paper capital ready for committed setups',
      });
    }
    paper.positions.filter((p) => p.status === 'open').forEach((p) => {
      const margin = (p.entry * p.remaining) / Math.max(1, p.plan.leverage);
      const pv = positionValue(p, live.quotes, live.now);
      nodes.push({
        id: p.id,
        label: `${p.plan.market} (${p.plan.side})`,
        value: margin,
        sharePct: 0,
        detail: `Size ${p.remaining} @ ${p.entry} · ${p.plan.leverage}x · uPnL ${money(pv?.pnl ?? null)}`,
      });
    });
    const total = nodes.reduce((s, n) => s + n.value, 0) || 1;
    return nodes.map((n) => ({ ...n, sharePct: (n.value / total) * 100 }));
  }, [v.available, v.balance, paper.positions, live.quotes, live.now]);

  const activeAlloc = allocationNodes.find((n) => n.id === selectedAllocId) ?? allocationNodes[0] ?? null;


  // Concept hero data: timestamped realized-balance series, window, and curve.
  const ovSeries = useMemo(() => {
    const pos = new Map(paper.positions.map((x) => [x.id, x]));
    const closes = paper.events.filter((e) => e.kind === 'close' && pos.has(e.position))
      .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
    const deltas = closes.map((e) => { const x = pos.get(e.position)!; return (e.price - x.entry) * e.size * (x.plan.side === 'long' ? 1 : -1); });
    let balance = paper.equity - deltas.reduce((a, b) => a + b, 0);
    const out = [{ t: -Infinity, value: balance }];
    closes.forEach((e, i) => { balance += deltas[i]; out.push({ t: Date.parse(e.at), value: balance }); });
    return out;
  }, [paper]);
  const ovWindow = OV_RANGES.find((r) => r.key === ovRange)!;
  const ovNow = live.now;
  const ovStart = ovWindow.ms ? ovNow - ovWindow.ms : Math.min(ovSeries[1]?.t ?? ovNow, ovNow - 3600000);
  const ovBaseline = [...ovSeries].reverse().find((x) => x.t <= ovStart)?.value ?? ovSeries[0].value;
  const ovPts = [
    { t: ovStart, value: ovBaseline },
    ...ovSeries.filter((x) => x.t > ovStart && x.t <= ovNow),
    { t: ovNow, value: ovSeries[ovSeries.length - 1].value },
  ];
  const rangeDelta = ovPts[ovPts.length - 1].value - ovPts[0].value;
  const ovMin = Math.min(...ovPts.map((x) => x.value));
  const ovMax = Math.max(...ovPts.map((x) => x.value));
  const ovFlat = ovMax - ovMin < 1e-9;
  const cy = (val: number) => (ovFlat ? 160 : 30 + ((ovMax - val) / (ovMax - ovMin)) * 220);
  const cx = (t: number) => ((t - ovStart) / Math.max(1, ovNow - ovStart)) * 1100;
  const curve = ovPts.map((pt, i) => {
    if (!i) return `M${cx(pt.t).toFixed(1)} ${cy(pt.value).toFixed(1)}`;
    const prev = ovPts[i - 1];
    const mx = (cx(prev.t) + cx(pt.t)) / 2;
    return `C${mx.toFixed(1)} ${cy(prev.value).toFixed(1)} ${mx.toFixed(1)} ${cy(pt.value).toFixed(1)} ${cx(pt.t).toFixed(1)} ${cy(pt.value).toFixed(1)}`;
  }).join(' ');
  const endY = cy(ovPts[ovPts.length - 1].value);

  const exposure = useMemo(() => {
    const m = new Map<string, number>();
    paper.positions.filter((x) => x.status === 'open').forEach((x) => {
      const sym = x.plan.market.split('-')[0];
      m.set(sym, (m.get(sym) ?? 0) + (x.entry * x.remaining) / Math.max(1, x.plan.leverage));
    });
    const total = [...m.values()].reduce((a, b) => a + b, 0);
    return total > 0 ? [...m].map(([symbol, val]) => ({ symbol, pct: (val / total) * 100 })).sort((a, b) => b.pct - a.pct).slice(0, 3) : [];
  }, [paper.positions]);

  const recentChecks = useMemo(() => reports(w)
    .slice()
    .sort((a, b) => Date.parse(a.execution.closedAt || a.execution.openedAt) - Date.parse(b.execution.closedAt || b.execution.openedAt))
    .slice(-3).reverse()
    .map((r) => ({
      id: r.execution.id,
      market: r.execution.market,
      when: dayLabel(r.execution.closedAt || r.execution.openedAt, live.now),
      passed: (r.result?.checks ?? []).filter((c) => c.status === 'pass').length,
      total: r.result?.checks.length ?? 0,
    })), [w, live.now]);

  function openMarket(market: string) {
    onSelectMarket?.(market);
    onPage('Trade');
  }

  return (
    <div className="ledger-overview">
      <section className="cx-ov" aria-label="Paper account overview">
        <h1 className="sr-only">Overview</h1>
        <div className="cx-ov-ticker mono" role="group" aria-label="Market prices">
          {MARKETS.map(({ id, symbol }) => {
            const quote = freshQuote(live.quotes[id], live.now);
            const change = quote ? spotChange(quote.price, quote.stats?.open) : null;
            return (
              <button key={id} type="button" onClick={() => openMarket(id)} aria-label={`Open ${symbol} in Terminal`}>
                {symbol} <b>{quote ? quote.price.toLocaleString('en-US', { maximumFractionDigits: quote.price >= 1000 ? 0 : 2, minimumFractionDigits: quote.price >= 1000 ? 0 : 2 }) : '—'}</b>{' '}
                {change === null ? '' : `${change >= 0 ? '+' : '−'}${Math.abs(change).toFixed(1)}%`}
              </button>
            );
          })}
        </div>

        <div className="cx-ov-top">
          <div>
            <div className="cx-eyebrow">Paper equity</div>
            <div className="cx-ov-equity">{money(v.equity)}</div>
            <div className="cx-mono cx-ov-delta">
              {`${rangeDelta >= 0 ? '+' : '−'}${money(Math.abs(rangeDelta))} realized ${OV_RANGES.find((r) => r.key === ovRange)!.phrase}`}
            </div>
            <div className="cx-ov-pills" role="group" aria-label="Equity range">
              {OV_RANGES.map((r) => (
                <button key={r.key} type="button" className="cx-pill" aria-pressed={ovRange === r.key} onClick={() => setOvRange(r.key)}>{r.label}</button>
              ))}
            </div>
          </div>
          <div className="cx-glass cx-ov-discipline">
            <svg width="92" height="92" viewBox="0 0 96 96" role="img" aria-label={stats.score === null ? 'No discipline score yet' : `Discipline ${stats.score} of 100`}>
              <circle cx="48" cy="48" r="40" fill="none" style={{ stroke: 'var(--glass-line)' }} strokeWidth="9" />
              <circle cx="48" cy="48" r="40" fill="none" stroke="var(--fg)" strokeWidth="9" strokeLinecap="round"
                strokeDasharray={`${((stats.score ?? 0) / 100) * 251.3} 251.3`} transform="rotate(-90 48 48)" />
              <text x="48" y="55" textAnchor="middle" fontSize="22" fontWeight="700" fill="var(--fg)">{stats.score ?? '—'}</text>
            </svg>
            <div>
              <div className="cx-eyebrow">Discipline avg</div>
              <div className="cx-ov-streak">Streak <b>{intel.streak} {intel.streak === 1 ? 'trade' : 'trades'}</b></div>
              <div className="cx-eyebrow" style={{ color: 'var(--fg)' }}>
                Guard · <span className="capitalize">{guard.rules.mode}</span> · {guard.lockedUntil > live.now ? 'locked' : 'unlocked'}
              </div>
            </div>
          </div>
        </div>

        <div className="cx-ov-chartwrap">
        <svg className="cx-ov-chart cx-pulse" viewBox="0 0 1100 300" preserveAspectRatio="none" role="img"
          aria-label={`Realized paper balance, ${OV_RANGES.find((r) => r.key === ovRange)!.label}`}>
          <defs>
            <linearGradient id="cx-ov-s" x1="0" x2="1"><stop offset="0" style={{ stopColor: 'var(--muted)' }} /><stop offset="1" style={{ stopColor: 'var(--fg)' }} /></linearGradient>
            <linearGradient id="cx-ov-f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style={{ stopColor: 'var(--fg)', stopOpacity: 0.22 }} /><stop offset="1" style={{ stopColor: 'var(--fg)', stopOpacity: 0 }} /></linearGradient>
            <filter id="cx-ov-b" x="-5%" y="-30%" width="110%" height="160%"><feGaussianBlur stdDeviation="7" /></filter>
          </defs>
          <path d={`${curve} L1100 300 L0 300 Z`} fill="url(#cx-ov-f)" />
          <path d={curve} fill="none" stroke="var(--fg)" strokeWidth="8" opacity="0.5" filter="url(#cx-ov-b)" vectorEffect="non-scaling-stroke" />
          <path d={curve} fill="none" stroke="url(#cx-ov-s)" strokeWidth="3" vectorEffect="non-scaling-stroke" />
        </svg>
        <span className="cx-ov-dot" style={{ top: `${(endY / 300) * 100}%` }} aria-hidden="true" />
        </div>

        <div className="cx-ov-cards">
          <div className="cx-glass">
            <div className="cx-eyebrow">Exposure</div>
            {exposure.length ? (
              <div className="cx-ov-spheres">
                {exposure.map((e, i) => (
                  <div key={e.symbol} className={`cx-sphere cx-sphere-${i}`}><span className="cx-mono">{e.symbol} {Math.round(e.pct)}%</span></div>
                ))}
              </div>
            ) : <p className="cx-ov-empty">No open positions.</p>}
          </div>
          <div className="cx-glass">
            <div className="cx-eyebrow">Active commitments</div>
            {activeCommitments.length ? activeCommitments.slice(-3).reverse().map((plan) => (
              <div className="cx-row" key={plan.id}>
                <span>{plan.market} <span className="capitalize">{plan.side}</span><span className="cx-mono cx-ov-sub"> {compact(plan.entry)}→{compact(plan.target)}</span></span>
                <span className="cx-pill cx-pill-sm">{plan.expiresAt ? `${Math.max(0, Math.ceil((Date.parse(plan.expiresAt) - live.now) / 3600000))}h left` : 'Open'}</span>
              </div>
            )) : <p className="cx-ov-empty">Committed plans appear here.</p>}
          </div>
          <div className="cx-glass">
            <div className="cx-eyebrow">Recent executions · checks passed</div>
            {recentChecks.length ? recentChecks.map((r) => (
              <div className="cx-row" key={r.id}>
                <span>{r.market}<span className="cx-mono cx-ov-sub"> {r.when}</span></span>
                <span className="cx-mono" style={{ color: r.total && r.passed / r.total >= 0.75 ? 'var(--fg)' : 'var(--muted)' }}>{r.total ? `${r.passed} / ${r.total}` : '—'}</span>
              </div>
            )) : <p className="cx-ov-empty">Closed trades appear here.</p>}
          </div>
        </div>
      </section>

      <details className="ledger-portfolio cx-ov-more">
        <summary><span>Markets, plans, executions &amp; risk controls</span><ChevronDown size={16} aria-hidden="true" /></summary>
        <div className="cx-ov-more-body">
          <button className="ledger-button ledger-button-primary" type="button" onClick={() => onPage('Commit')}>
            <Plus size={15} aria-hidden="true" /> Create plan
          </button>
      <dl className="ledger-account-strip" aria-label="Paper account summary">
        {[
          ['Simulated equity', money(v.equity)],
          ['Available margin', money(v.available)],
          ['Unrealized P&L', money(v.pnl)],
          ['Discipline score', stats.score === null ? '—' : `${stats.score} / 100`],
        ].map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd className={label === 'Unrealized P&L' ? changeColor(v.pnl) : undefined}>{value}</dd>
          </div>
        ))}
      </dl>

      <div className="ledger-overview-grid">
        <section className="ledger-data-panel" aria-label={view}>
          <div className="ledger-data-toolbar">
            <div className="ledger-switch" role="group" aria-label="Overview views">
              {VIEWS.map((item) => (
                <button key={item} type="button" aria-pressed={view === item} onClick={() => setView(item)}>{item}</button>
              ))}
            </div>
            {view === 'Markets' && <span className="ledger-feed"><i data-connected={live.status === 'Connected'} aria-hidden="true" />{live.status}</span>}
          </div>
          {view === 'Markets' && (
            <>
              <p className="ledger-data-caption">Coinbase spot reference prices · USD</p>
              <div className="ledger-table-wrap">
                <table className="ledger-data-table ledger-markets-table" aria-label="Market watchlist">
                  <thead><tr>
                    <th scope="col">Market</th><th scope="col">Last price</th><th scope="col">24h</th>
                    <th scope="col" className="ledger-market-range">24h range</th><th scope="col"><span className="sr-only">Open market</span></th>
                  </tr></thead>
                  <tbody>
                    {MARKETS.map(({ id, symbol, name, tone }) => {
                      const quote = freshQuote(live.quotes[id], live.now);
                      const change = quote ? spotChange(quote.price, quote.stats?.open) : null;
                      return (
                        <tr key={id}>
                          <th scope="row">
                            <div className="ledger-market">
                              <span className="ledger-market-icon" data-tone={tone} aria-hidden="true">{symbol[0]}</span>
                              <span><strong>{symbol} / USD</strong><small>{name}</small></span>
                            </div>
                          </th>
                          <td className="tabular-nums">{money(quote?.price)}</td>
                          <td className={`tabular-nums ${changeColor(change)}`}>{change === null ? '—' : `${change > 0 ? '+' : ''}${change.toFixed(2)}%`}</td>
                          <td className="ledger-market-range tabular-nums">
                            {quote?.stats?.low != null && quote.stats.high != null ? `${money(quote.stats.low)} – ${money(quote.stats.high)}` : '—'}
                          </td>
                          <td><button className="ledger-button ledger-button-primary ledger-table-action" type="button" aria-label={`Open ${name} in Terminal`} onClick={() => openMarket(id)}>Open <ArrowUpRight size={12} /></button></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
          {view === 'Plans' && (
            <>
              <div className="ledger-data-caption"><span>{activeCommitments.length} active</span><button type="button" onClick={() => onPage('Commit')}>All plans <ArrowRight size={13} /></button></div>
              {activeCommitments.length ? (
                <div className="ledger-table-wrap">
                  <table className="ledger-data-table" aria-label="Active trading plans">
                    <thead><tr><th scope="col">Market</th><th scope="col">Side</th><th scope="col">Entry</th><th scope="col">Stop</th><th scope="col">Target</th><th scope="col">Leverage</th></tr></thead>
                    <tbody>
                      {activeCommitments.slice(-4).reverse().map((plan) => (
                        <tr key={plan.id}>
                          <th scope="row">{plan.market}</th><td className="capitalize">{plan.side}</td>
                          <td className="tabular-nums">{money(plan.entry)}</td><td className="tabular-nums">{money(plan.stop)}</td>
                          <td className="tabular-nums">{money(plan.target)}</td><td>{plan.leverage}×</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : <p className="ledger-empty">Committed plans appear here once you create a setup.</p>}
            </>
          )}
          {view === 'Executions' && (
            <>
              <div className="ledger-data-caption"><span>{stats.count} journal records</span><button type="button" onClick={() => onPage('Replay')}>Open Replay <ArrowRight size={13} /></button></div>
              {recentExecutions.length ? (
                <div className="ledger-table-wrap">
                  <table className="ledger-data-table" aria-label="Recent executions">
                    <thead><tr><th scope="col">Market</th><th scope="col">Side</th><th scope="col">Source</th><th scope="col">Entry</th><th scope="col">Exit</th><th scope="col">P&L</th></tr></thead>
                    <tbody>
                      {recentExecutions.map((execution) => (
                        <tr key={execution.id}>
                          <th scope="row">{execution.market}</th><td className="capitalize">{execution.side}</td><td className="capitalize">{execution.source}</td>
                          <td className="tabular-nums">{execution.entry.toLocaleString('en-US')}</td>
                          <td className="tabular-nums">{execution.exit?.toLocaleString('en-US') ?? '—'}</td>
                          <td className={`tabular-nums ${changeColor(execution.pnl)}`}>{execution.pnl?.toLocaleString('en-US', { maximumFractionDigits: 2 }) ?? '—'}{execution.pnl != null && execution.currency ? ` ${execution.currency}` : ''}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : <p className="ledger-empty">Completed paper trades and imported journal records appear here.</p>}
            </>
          )}
        </section>

        <aside className="ledger-insights" aria-label="Discipline tools">
          <section className="ledger-card ledger-guard-card">
            <span className="ledger-insight-icon"><ShieldCheck size={18} strokeWidth={1.7} /></span>
            <h2>Risk controls</h2>
            <dl>
              <div><dt>Guard mode</dt><dd className="capitalize">{guard.rules.mode}</dd></div>
              <div><dt>Risk per trade</dt><dd>{guard.rules.maxRiskPct}% max</dd></div>
              <div><dt>Leverage</dt><dd>{guard.rules.maxLeverage}× max</dd></div>
              <div><dt>Daily trade limit</dt><dd>{guard.rules.maxTrades}</dd></div>
              <div><dt>Strict lock</dt><dd>{guard.lockedUntil > live.now ? 'Active' : 'Unlocked'}</dd></div>
            </dl>
            <button className="ledger-card-link" type="button" onClick={() => onPage('Guard')}>Manage Guard <ArrowRight size={14} /></button>
          </section>
          <section className="ledger-card">
            <span className="ledger-insight-icon"><Sparkles size={17} strokeWidth={1.7} /></span>
            <h2>Coaching focus</h2>
            <p>{intel.focus ? `Current focus: ${intel.focus}.` : 'Lantern looks for recurring patterns as you record executions.'}</p>
            <button className="ledger-card-link" type="button" onClick={() => onPage('Lantern')}>Open Lantern <ArrowRight size={14} /></button>
          </section>
        </aside>
      </div>

        </div>
      </details>

      <details className="ledger-portfolio">
        <summary><span>Portfolio details</span><ChevronDown size={16} aria-hidden="true" /></summary>
        <div className="ledger-portfolio-grid">
          <section className="ledger-card min-w-0">
            <h2>Realized balance</h2>
            <p>{money(v.balance)} · {money(v.used)} reserved margin</p>
              <div className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
                <span className="text-[var(--muted)]">Realized balance curve · Paper fills only</span>
                <div className="inline-flex border border-[var(--border)] bg-[var(--bg)] p-0.5" role="group" aria-label="Balance history range">
                  {[
                    [10, '10 fills'],
                    [30, '30 fills'],
                    [0, 'All'],
                  ].map(([n, label]) => (
                    <button
                      key={n}
                      type="button"
                      aria-pressed={rangeCount === n}
                      onClick={() => setRangeCount(Number(n))}
                      className={`px-2.5 py-1 text-[11px] font-mono transition-colors cursor-pointer ${
                        rangeCount === n
                          ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                          : 'text-[var(--muted)] hover:text-[var(--fg)]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {points.length > 1 ? (
                <svg
                  className="w-full h-56"
                  viewBox="0 0 760 216"
                  role="img"
                  aria-label="Realized paper balance by recorded close event"
                >
                  {[20, 62, 104, 146, 188].map((posY, i) => (
                    <g key={posY}>
                      <line x1="48" x2="736" y1={posY} y2={posY} stroke="var(--border)" strokeWidth="1" />
                      <text x="0" y={posY + 4} fontSize="10" fontFamily="JetBrains Mono" fill="var(--muted)">
                        {(max - (range * i) / 4).toFixed(0)}
                      </text>
                    </g>
                  ))}
                  <path d={`${path} L736 192 L48 192 Z`} fill="var(--chart-area)" />
                  <path d={path} fill="none" stroke="var(--fg)" strokeWidth="1.75" vectorEffect="non-scaling-stroke" />
                  <text x="48" y="210" fill="var(--muted)" fontSize="10" fontFamily="JetBrains Mono">
                    Start of window
                  </text>
                  <text x="736" y="210" textAnchor="end" fill="var(--muted)" fontSize="10" fontFamily="JetBrains Mono">
                    Latest close
                  </text>
                </svg>
              ) : (
                <div className="min-h-36 border border-dashed border-[var(--border)] flex flex-col items-center justify-center text-center p-6">
                  <div className="text-sm font-medium text-[var(--fg)]">No realized balance history yet</div>
                  <p className="text-xs text-[var(--muted)] mt-1 max-w-sm">
                    Commit a setup and close a simulated position in the Terminal to plot realized balance progression.
                  </p>
                </div>
              )}
            </section>
            <section className="ledger-card min-w-0 flex flex-col justify-between">
              <div>
                <div className="pb-3 border-b border-[var(--border)]">
                  <h2>Portfolio allocation</h2>
                </div>
                {allocationNodes.length ? (
                  <div className="mt-3 space-y-2" role="group" aria-label="Margin allocation">
                    {allocationNodes.map((node) => (
                      <button
                        key={node.id}
                        type="button"
                        aria-pressed={activeAlloc?.id === node.id}
                        onClick={() => setSelectedAllocId(node.id)}
                        className="ledger-diagram-row"
                      >
                        <span className="flex justify-between gap-2">
                          <span className="font-medium">{node.label}</span>
                          <span className="tabular-nums">{node.sharePct.toFixed(1)}%</span>
                        </span>
                        <span className="ledger-diagram-track" aria-hidden="true">
                          <span style={{ width: `${node.sharePct}%` }} />
                        </span>
                      </button>
                    ))}
                  </div>
                ) : <p>No margin allocation to display.</p>}
              </div>

              {activeAlloc && (
                <div className="mt-3 pt-3 border-t border-[var(--border)] text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 font-medium">
                    <span>{activeAlloc.label}</span>
                    <span className="font-mono">{money(activeAlloc.value)} · {activeAlloc.sharePct.toFixed(1)}%</span>
                  </div>
                  <p className="text-[11px] text-[var(--muted)] mt-1">{activeAlloc.detail}</p>
                </div>
              )}
            </section>
        </div>
      </details>
    </div>
  );
}
