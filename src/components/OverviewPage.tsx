import React, { useMemo, useState } from 'react';
import { ArrowRight, ArrowUpRight, ChevronDown, Plus, ShieldCheck, Sparkles } from 'lucide-react';
import type { Workspace } from '../workspace';
import type { Paper } from '../paper';
import { summary } from '../workspace';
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

  const [view, setView] = useState<(typeof VIEWS)[number]>('Plans');
  const [rangeCount, setRangeCount] = useState(0);
  const [selectedAllocId, setSelectedAllocId] = useState<string | null>(null);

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

  function openMarket(market: string) {
    onSelectMarket?.(market);
    onPage('Trade');
  }

  return (
    <div className="ledger-overview">
      <nav className="concept-quotes" aria-label="Spot reference prices">{MARKETS.map(({id, symbol}) => {
        const quote = freshQuote(live.quotes[id], live.now);
        return <button key={id} type="button" onClick={() => openMarket(id)}>{symbol} <strong>{money(quote?.price)}</strong></button>;
      })}</nav>
      <header className="ledger-overview-heading">
        <div>
          <p className="concept-label">Paper equity</p>
          <h1 className="concept-equity">{money(v.equity)}</h1>
        </div>
        <button className="ledger-button ledger-button-primary" type="button" onClick={() => onPage('Commit')}>
          <Plus size={15} aria-hidden="true" /> Create plan
        </button>
      </header>

      <dl className="ledger-account-strip" aria-label="Paper account summary">
        {[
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

      <section aria-label="Balance and allocation">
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
      </section>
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
  );
}
