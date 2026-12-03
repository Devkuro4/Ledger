import React, { useMemo, useState } from 'react';
import { ArrowUpRight, ShieldCheck, Sparkles, Table as TableIcon, Box } from 'lucide-react';
import type { Workspace } from '../workspace';
import type { Paper } from '../paper';
import { summary } from '../workspace';
import { useLivePrices } from '../live-prices';
import { valuation, freshQuote, positionValue } from '../valuation';
import { equitySeries } from '../appearance-model';
import { intelligence } from '../intelligence';
import { freshGuard } from '../guard-model';
import { planState } from '../commit-model';
import { PortfolioSpheres3D, type AllocationNode } from '../three/PortfolioSpheres3D';

const money = (n: number | null) =>
  n === null ? '—' : n.toLocaleString('en-US', { style: 'currency', currency: 'USD' });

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

  const [rangeCount, setRangeCount] = useState(0);
  const [allocMode, setAllocMode] = useState<'3d' | 'table'>('3d');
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

  const openPositions = paper.positions.filter((p) => p.status === 'open');
  const activeCommitments = w.plans.filter(
    (p) => planState(p, w.plans, w.executions, paper.positions) === 'committed'
  );
  const recentExecutions = w.executions.slice(-5).reverse();

  // Build real portfolio allocation nodes for 3D spheres & accessible table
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
    openPositions.forEach((p) => {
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
  }, [v.available, v.balance, openPositions, live.quotes, live.now]);

  const activeAlloc = allocationNodes.find((n) => n.id === selectedAllocId) ?? allocationNodes[0] ?? null;

  return (
    <div className="space-y-6">
      {/* Top KPI Strip + Equity Chart */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <section className="xl:col-span-8 border border-[var(--border)] bg-[var(--bg-elevated)] p-6">
          <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[var(--border)]">
            <div>
              <div className="text-xs font-mono uppercase tracking-[0.12em] text-[var(--muted)]">
                Simulated Equity · USD
              </div>
              <div className="mt-1.5 font-mono text-3xl sm:text-4xl font-semibold tracking-tight text-[var(--fg)]">
                {money(v.equity)}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono text-[var(--muted)]">
                <span>Realized {money(v.balance)}</span>
                <span aria-hidden="true">·</span>
                <span
                  className={
                    v.pnl === null
                      ? ''
                      : v.pnl > 0
                        ? 'text-[var(--fin-up)]'
                        : v.pnl < 0
                          ? 'text-[var(--fin-down)]'
                          : ''
                  }
                >
                  Unrealized {money(v.pnl)}
                </span>
                <span aria-hidden="true">·</span>
                <span>Reference feed: {live.status}</span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onPage('Commit')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
              >
                Create plan
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onPage('Trade')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-[var(--border-strong)] bg-[var(--bg)] text-[var(--fg)] hover:border-[var(--fg)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Open terminal
              </button>
            </div>
          </div>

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
            <div className="h-52 border border-dashed border-[var(--border)] flex flex-col items-center justify-center text-center p-6">
              <div className="text-sm font-medium text-[var(--fg)]">No realized balance history yet</div>
              <p className="text-xs text-[var(--muted)] mt-1 max-w-sm">
                Commit a setup and close a simulated position in the Terminal to plot realized balance progression.
              </p>
            </div>
          )}
        </section>

        {/* Right Column: Portfolio Allocation 3D Spheres / Accessible Table */}
        <section className="xl:col-span-4 border border-[var(--border)] bg-[var(--bg-elevated)] p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--border)]">
              <div>
                <h2 className="text-sm font-semibold text-[var(--fg)]">Portfolio Allocation</h2>
                <p className="text-[11px] text-[var(--muted)]">Sphere radius reflects actual margin share</p>
              </div>
              <div className="inline-flex border border-[var(--border)] bg-[var(--bg)] p-0.5">
                <button
                  type="button"
                  onClick={() => setAllocMode('3d')}
                  aria-pressed={allocMode === '3d'}
                  className={`px-2 py-1 text-[11px] inline-flex items-center gap-1 cursor-pointer ${
                    allocMode === '3d' ? 'bg-[var(--accent)] text-[var(--accent-fg)]' : 'text-[var(--muted)]'
                  }`}
                >
                  <Box className="w-3 h-3" /> 3D
                </button>
                <button
                  type="button"
                  onClick={() => setAllocMode('table')}
                  aria-pressed={allocMode === 'table'}
                  className={`px-2 py-1 text-[11px] inline-flex items-center gap-1 cursor-pointer ${
                    allocMode === 'table' ? 'bg-[var(--accent)] text-[var(--accent-fg)]' : 'text-[var(--muted)]'
                  }`}
                >
                  <TableIcon className="w-3 h-3" /> Table
                </button>
              </div>
            </div>

            <div className="mt-3">
              {allocMode === '3d' ? (
                <PortfolioSpheres3D
                  nodes={allocationNodes}
                  selectedId={activeAlloc?.id ?? null}
                  onSelect={setSelectedAllocId}
                  height={230}
                />
              ) : (
                <div className="border border-[var(--border)] divide-y divide-[var(--border)]">
                  {allocationNodes.map((node) => (
                    <button
                      key={node.id}
                      type="button"
                      onClick={() => setSelectedAllocId(node.id)}
                      className={`w-full px-3 py-2.5 text-left flex items-center justify-between text-xs cursor-pointer ${
                        activeAlloc?.id === node.id ? 'bg-[var(--bg-muted)]' : 'hover:bg-[var(--bg)]'
                      }`}
                    >
                      <span className="font-medium truncate">{node.label}</span>
                      <span className="font-mono text-[var(--muted)] shrink-0">
                        {money(node.value)} ({node.sharePct.toFixed(1)}%)
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {activeAlloc && (
            <div className="mt-3 pt-3 border-t border-[var(--border)] text-xs">
              <div className="flex items-center justify-between font-medium">
                <span>{activeAlloc.label}</span>
                <span className="font-mono">{money(activeAlloc.value)} · {activeAlloc.sharePct.toFixed(1)}%</span>
              </div>
              <p className="text-[11px] text-[var(--muted)] mt-1">{activeAlloc.detail}</p>
            </div>
          )}
        </section>
      </div>

      {/* Account Metrics Strip */}
      <section aria-label="Account overview">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 border border-[var(--border)] bg-[var(--bg-elevated)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--border)]">
          {[
            ['Available Margin', money(v.available)],
            ['Reserved Margin', money(v.used)],
            ['Discipline Score', stats.score === null ? '—' : `${stats.score} / 100`],
            ['Journal Records', String(stats.count)],
            ['Active Commitments', String(activeCommitments.length)],
          ].map(([label, value]) => (
            <div key={label} className="p-4">
              <div className="text-[11px] text-[var(--muted)]">{label}</div>
              <div className="font-mono text-lg font-semibold mt-1 text-[var(--fg)]">{value}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Middle Row: Market Watchlist + Guard Status + Today's Coaching Insight */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 border border-[var(--border)] bg-[var(--bg-elevated)] p-5">
          <div className="flex items-center justify-between pb-3 border-b border-[var(--border)]">
            <div>
              <h2 className="text-sm font-semibold">Market Watchlist</h2>
              <p className="text-[11px] text-[var(--muted)]">Coinbase Exchange spot reference marks</p>
            </div>
            <button
              type="button"
              onClick={() => onPage('Trade')}
              className="text-xs font-medium text-[var(--fg)] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              Trade <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="divide-y divide-[var(--border)] mt-2">
            {['SOL-PERP', 'BTC-PERP', 'ETH-PERP'].map((m) => {
              const quote = freshQuote(live.quotes[m], live.now);
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    onSelectMarket?.(m);
                    onPage('Trade');
                  }}
                  className="w-full py-3 flex items-center justify-between text-left hover:bg-[var(--bg)] px-2 -mx-2 transition-colors cursor-pointer"
                >
                  <div>
                    <div className="text-xs font-semibold text-[var(--fg)]">{m}</div>
                    <div className="text-[11px] font-mono text-[var(--muted)]">{m.replace('-PERP', ' / USD Spot')}</div>
                  </div>
                  <div className="text-right font-mono">
                    <div className="text-sm font-semibold">{money(quote?.price ?? null)}</div>
                    <div className="text-[11px] text-[var(--muted)]">
                      {quote?.stats?.bid && quote?.stats?.ask
                        ? `Bid ${quote.stats.bid.toFixed(2)}`
                        : 'Reference only'}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <section className="lg:col-span-3 border border-[var(--border)] bg-[var(--bg-elevated)] p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-[var(--border)]">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[var(--fg)]" strokeWidth={1.5} />
                <h2 className="text-sm font-semibold">Guard Status</h2>
              </div>
              <button
                type="button"
                onClick={() => onPage('Guard')}
                className="text-xs text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
              >
                Configure
              </button>
            </div>
            <dl className="mt-4 space-y-2.5 text-xs">
              <div className="flex justify-between">
                <dt className="text-[var(--muted)]">Accountability</dt>
                <dd className="font-mono font-semibold uppercase">{guard.rules.mode}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--muted)]">Max Risk / Trade</dt>
                <dd className="font-mono">{guard.rules.maxRiskPct}%</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--muted)]">Max Leverage</dt>
                <dd className="font-mono">{guard.rules.maxLeverage}x</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--muted)]">Daily Trade Limit</dt>
                <dd className="font-mono">{guard.rules.maxTrades} / UTC day</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--muted)]">Strict Lock</dt>
                <dd className="font-mono">
                  {guard.lockedUntil > Date.now() ? 'Active' : 'Unlocked'}
                </dd>
              </div>
            </dl>
          </div>
          <div className="mt-4 pt-3 border-t border-[var(--border)] text-[11px] text-[var(--muted)]">
            Constitution v{guard.version} · Safe exits always allowed
          </div>
        </section>

        <section className="lg:col-span-4 border border-[var(--border)] bg-[var(--bg-elevated)] p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-[var(--border)]">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[var(--fg)]" strokeWidth={1.5} />
                <h2 className="text-sm font-semibold">Today&apos;s Coaching Insight</h2>
              </div>
              <button
                type="button"
                onClick={() => onPage('Lantern')}
                className="text-xs text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
              >
                Open Lantern
              </button>
            </div>
            <p className="mt-4 text-xs sm:text-sm text-[var(--fg-secondary)] leading-relaxed">
              {intel.focus
                ? `Current evidence-grounded focus: ${intel.focus}. Review executions where actual parameters diverged from your original commitment.`
                : 'No recurring deviation has reached the three-observation threshold yet. Continue committing clear setups with defined stop invalidations.'}
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-[var(--border)] flex items-center justify-between text-xs font-mono text-[var(--muted)]">
            <span>Eligible streak: {intel.streak}</span>
            <span>Complete evidence: {intel.eligible}</span>
          </div>
        </section>
      </div>

      {/* Bottom Row: Current Commitments & Recent Executions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="border border-[var(--border)] bg-[var(--bg-elevated)] p-5">
          <div className="flex items-center justify-between pb-3 border-b border-[var(--border)]">
            <h2 className="text-sm font-semibold">Current Trading Commitments</h2>
            <button
              type="button"
              onClick={() => onPage('Commit')}
              className="text-xs text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
            >
              All plans
            </button>
          </div>
          {activeCommitments.length ? (
            <div className="divide-y divide-[var(--border)] mt-2">
              {activeCommitments.slice(-4).reverse().map((p) => (
                <div key={p.id} className="py-3 flex items-center justify-between gap-4 text-xs">
                  <div>
                    <div className="font-semibold">
                      {p.market} · <span className="uppercase">{p.side}</span>
                    </div>
                    <div className="font-mono text-[11px] text-[var(--muted)] mt-0.5">
                      Entry {p.entry} · Stop {p.stop} · Target {p.target} · {p.leverage}x
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onPage('Trade')}
                    className="px-2.5 py-1 border border-[var(--border-strong)] text-[11px] font-medium hover:border-[var(--fg)] cursor-pointer"
                  >
                    Trade
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[var(--muted)] py-6">
              No active committed setups. Create a blueprint in Commit before entering the terminal.
            </p>
          )}
        </section>

        <section className="border border-[var(--border)] bg-[var(--bg-elevated)] p-5">
          <div className="flex items-center justify-between pb-3 border-b border-[var(--border)]">
            <h2 className="text-sm font-semibold">Recent Executions</h2>
            <button
              type="button"
              onClick={() => onPage('Replay')}
              className="text-xs text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
            >
              Open Replay
            </button>
          </div>
          {recentExecutions.length ? (
            <div className="divide-y divide-[var(--border)] mt-2">
              {recentExecutions.map((e) => (
                <div key={e.id} className="py-3 flex items-center justify-between gap-4 text-xs">
                  <div>
                    <div className="font-semibold">
                      {e.market} · <span className="uppercase">{e.side}</span>
                    </div>
                    <div className="font-mono text-[11px] text-[var(--muted)] mt-0.5">
                      {e.source} · Entry {e.entry} → Exit {e.exit}
                    </div>
                  </div>
                  <div
                    className={`font-mono font-semibold ${
                      (e.pnl ?? 0) > 0
                        ? 'text-[var(--fin-up)]'
                        : (e.pnl ?? 0) < 0
                          ? 'text-[var(--fin-down)]'
                          : 'text-[var(--muted)]'
                    }`}
                  >
                    {e.pnl !== undefined ? `${e.pnl >= 0 ? '+' : ''}${e.pnl.toFixed(2)}` : '—'}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[var(--muted)] py-6">
              No recorded executions yet. Complete a simulated paper trade or import an external journal in Connections.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
