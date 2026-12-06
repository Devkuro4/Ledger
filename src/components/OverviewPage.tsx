import React, { useMemo, useState } from 'react';
import type { Workspace } from '../workspace';
import type { Paper } from '../paper';
import { reports, summary } from '../workspace';
import { useLivePrices } from '../live-prices';
import { valuation, freshQuote, positionValue } from '../valuation';
import { balanceHistory, equityWindow, type EquityRange } from './overview-history';
import './overview.css';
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
  onStartPractice,
}: {
  w: Workspace;
  paper: Paper;
  onPage: (p: string) => void;
  onSelectMarket?: (m: string) => void;
  onStartPractice?: () => void;
}) {
  const live = useLivePrices();
  const v = valuation(paper, live.quotes, live.now);
  const stats = summary(w);
  const intel = intelligence(w);
  const guard = w.guardState ?? freshGuard();
  const [activeRange, setActiveRange] = useState<EquityRange>('1W');
  const history = useMemo(() => balanceHistory(paper), [paper]);
  const points = useMemo(() => equityWindow(history, activeRange, live.now, v.equity),
    [history, activeRange, live.now, v.equity]);
  const curve = useMemo(() => buildSmoothCurve(points), [points]);
  const currentEquity = v.equity ?? v.balance;
  const deltaVal = currentEquity - points[0].value;
  const deltaSign = deltaVal >= 0 ? '+' : '−';
  const deltaPeriodLabel = { '1D': 'past day', '1W': 'past week', '1M': 'past month', All: 'all time' }[activeRange];

  const disciplineScore = stats.score ?? 0;
  const ringCircumference = 251;
  const ringDash = Math.round((disciplineScore / 100) * ringCircumference);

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
  const dotTopPct = `${((curve.lastY / 320) * 100).toFixed(2)}%`;

  return (
    <div className="overview-board">
      <div className="overview-wave">
        <div className="relative w-full h-full">
          <svg
            className="block w-full h-full"
            style={{ color: 'var(--cx-text)' }}
            viewBox="0 0 1100 320"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="ov-stroke" x1="0" x2="1">
                <stop offset="0" stopColor="var(--cx-dim)" />
                <stop offset="1" stopColor="var(--cx-text)" />
              </linearGradient>
              <linearGradient id="ov-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="var(--cx-text)" stopOpacity=".22" />
                <stop offset="1" stopColor="var(--cx-text)" stopOpacity="0" />
              </linearGradient>
              <filter id="ov-blur" x="-5%" y="-30%" width="110%" height="160%">
                <feGaussianBlur stdDeviation="7" />
              </filter>
            </defs>
            <path d={curve.area} fill="url(#ov-fill)" />
            <path
              d={curve.line}
              fill="none"
              stroke="currentColor"
              strokeWidth="8"
              opacity=".42"
              filter="url(#ov-blur)"
            />
            <path
              d={curve.line}
              fill="none"
              stroke="url(#ov-stroke)"
              strokeWidth="3"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          {/* Crisp non-distorted endpoint orb anchored to x=1092/1100 */}
          <span
            className="absolute w-3 h-3 rounded-full"
            aria-hidden="true"
            style={{
              right: '0.73%',
              top: dotTopPct,
              transform: 'translate(50%, -50%)',
              background: 'var(--cx-text)',
              boxShadow: '0 0 14px var(--cx-text)',
            }}
          />
          {curve.isFlat && (
            <p className="overview-caption overview-wave-caption">
              Equity unchanged · illustrative wave
            </p>
          )}
        </div>
      </div>

      {/* Top Hero Content */}
      <div className="overview-hero">
          <div className="space-y-3">
            <div className="flex flex-wrap gap-x-6 gap-y-1.5">
              {MARKETS.map(({ id, symbol }) => {
                const quote = freshQuote(live.quotes[id], live.now);
                const chg = quote ? spotChange(quote.price, quote.stats?.open) : null;
                const pctStr = chg == null ? '' : ` ${chg >= 0 ? '+' : '−'}${Math.abs(chg).toFixed(1)}%`;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => openMarket(id)}
                    className="cx-m bg-transparent border-0 p-0 text-left cursor-pointer text-[var(--cx-muted)] hover:text-[var(--cx-text)] transition-colors text-[11px]"
                  >
                    {symbol} <b className="text-[var(--cx-text)] font-semibold">{quote ? compactPrice(quote.price) : '—'}</b>
                    {pctStr}
                  </button>
                );
              })}
            </div>

            <div>
              <div className="cx-k">{v.equity === null ? 'Realized paper balance' : 'Paper equity'}</div>
              {v.equity === null && <p className="overview-caption">Awaiting fresh position prices</p>}
              <div
                className="tabular-nums mt-0.5"
                style={{ fontSize: 'clamp(44px, 5vw, 64px)', fontWeight: 700, letterSpacing: '-0.03em', lineHeight: 1.04 }}
              >
                {moneyFmt.format(currentEquity)}
              </div>
              <div className="cx-m mt-1 text-sm text-[var(--cx-subtle)]">
                {deltaSign}
                {moneyFmt.format(Math.abs(deltaVal))} {deltaPeriodLabel}
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              {RANGES.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  aria-pressed={activeRange === r.id}
                  onClick={() => setActiveRange(r.id)}
                  className={`cx-pill cx-pill-btn ${activeRange === r.id ? 'on' : ''}`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overview-score cx-float-card flex items-center gap-4 min-h-[128px]">
            <svg
              width="88"
              height="88"
              viewBox="0 0 96 96"
              role="img"
              aria-label={stats.score === null ? 'Discipline score unavailable' : `Discipline ${stats.score} of 100`}
              className="shrink-0"
            >
              <circle cx="48" cy="48" r="40" fill="none" stroke="var(--cx-line)" strokeWidth="9" />
              {stats.score != null && ringDash > 0 && (
                <circle
                  cx="48"
                  cy="48"
                  r="40"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="9"
                  strokeLinecap="round"
                  strokeDasharray={`${ringDash} ${ringCircumference}`}
                  transform="rotate(-90 48 48)"
                />
              )}
              <text x="48" y="55" textAnchor="middle" fontSize="22" fontWeight="700" fill="currentColor">
                {stats.score ?? '—'}
              </text>
            </svg>
            <div className="min-w-0">
              <div className="cx-k">Discipline avg</div>
              <div className="text-[15px] my-1.5">
                Streak <b>{intel.streak} trades</b>
              </div>
              <button
                type="button"
                onClick={() => onPage(pauseActive ? 'Eclipse' : 'Guard')}
                className="cx-k bg-transparent border-0 p-0 cursor-pointer hover:underline text-left"
                style={{ color: 'var(--cx-text)' }}
              >
                Guard · {guardModeText} · {entryStatus}
              </button>
            </div>
          </div>
      </div>

      <div className="overview-cards">
          <div className="cx-float-card flex flex-col justify-between min-h-[150px]">
            <div className="cx-k">Exposure</div>
            <div className="flex items-center justify-around gap-3 pt-3 pb-1">
              {!exposureSpheres.length && <p className="overview-caption">No open positions</p>}
              {exposureSpheres.map((s, idx) => {
                const styles = [
                  {
                    size: 78,
                    bg: 'radial-gradient(circle at 35% 30%, #fff, #a1a1aa)',
                    shadow: '0 0 26px rgba(161,161,170,0.65)',
                  },
                  {
                    size: 56,
                    bg: 'radial-gradient(circle at 35% 30%, #e4e4e7, #71717a)',
                    shadow: '0 0 22px rgba(113,113,122,0.55)',
                  },
                  {
                    size: 44,
                    bg: 'radial-gradient(circle at 35% 30%, #a1a1aa, #52525b)',
                    shadow: '0 0 18px rgba(82,82,91,0.55)',
                  },
                ][idx] ?? {
                  size: 44,
                  bg: 'radial-gradient(circle at 35% 30%, #a1a1aa, #52525b)',
                  shadow: '0 0 18px rgba(82,82,91,0.55)',
                };
                return (
                  <button
                    key={s.symbol}
                    type="button"
                    onClick={() => openMarket(s.market)}
                    title={`Open ${s.market} in Terminal`}
                    style={{
                      display: 'grid',
                      placeContent: 'center',
                      textAlign: 'center',
                      width: styles.size,
                      height: styles.size,
                      borderRadius: '50%',
                      border: 0,
                      cursor: 'pointer',
                      background: styles.bg,
                      boxShadow: styles.shadow,
                    }}
                  >
                    <div className="cx-m text-xs font-medium text-[#050505] leading-tight">
                      {s.symbol} {s.pct}%
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="cx-float-card flex flex-col justify-between min-h-[150px]">
            <div className="cx-k mb-1">Active commitments</div>
            <div className="flex-1 flex flex-col justify-center">
              {commitmentRows.length > 0 ? (
                commitmentRows.map(({ plan, badge }) => (
                  <button type="button"
                    key={plan.id}
                    className="cx-r cursor-pointer hover:opacity-85 transition-opacity"
                    onClick={() => onPage('Commit')}
                  >
                    <span className="truncate">
                      {plan.market} {plan.side === 'long' ? 'Long' : 'Short'}
                      <span className="cx-m text-[var(--cx-muted)]">
                        {' '}
                        {compactLevel(plan.entry)}→{compactLevel(plan.target)}
                      </span>
                    </span>
                    <span className="cx-pill !py-0.5 !px-2.5 text-[11px] shrink-0">{badge}</span>
                  </button>
                ))
              ) : (
                <div className="py-4 text-xs text-[var(--cx-muted)]">
                  No active commitments.{' '}
                  <button type="button" onClick={() => onPage('Commit')} className="underline text-[var(--cx-text)] cursor-pointer">
                    Create plan
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="cx-float-card flex flex-col justify-between min-h-[150px]">
            <div className="cx-k mb-1">Recent executions · checks passed</div>
            <div className="flex-1 flex flex-col justify-center">
              {recentReports.length > 0 ? (
                recentReports.map(({ execution, result }) => {
                  const checks = result?.checks ?? [];
                  const passed = checks.filter((c) => c.status === 'pass').length;
                  const total = checks.length;
                  return (
                    <button type="button"
                      key={execution.id}
                      className="cx-r cursor-pointer hover:opacity-85 transition-opacity"
                      onClick={() => onPage('Mirror')}
                    >
                      <span>
                        {execution.market}
                        <span className="cx-m text-[var(--cx-muted)]">
                          {' '}
                          {relativeDayLabel(execution.closedAt ?? execution.openedAt)}
                        </span>
                      </span>
                      <span className="cx-m" style={{ color: passed >= 3 ? 'var(--cx-text)' : 'var(--cx-muted)' }}>
                        {total ? `${passed} / ${total}` : 'Unverified'}
                      </span>
                    </button>
                  );
                })
              ) : (
                <div className="py-4 text-xs text-[var(--cx-muted)]">
                  No trades recorded yet.{' '}
                  <button type="button" onClick={() => onPage('Trade')} className="underline text-[var(--cx-text)] cursor-pointer">
                    Open Trade
                  </button>
                </div>
              )}
            </div>
          </div>
      </div>

      {/* Five-second Next Action & Beginner Practice Bar */}
      <section className="cx-float-card flex flex-wrap items-center justify-between gap-4 !py-3.5 !px-5">
        <div className="min-w-0 space-y-0.5">
          <div className="cx-k">
            {pauseActive
              ? 'Eclipse pause active · Exits remain open'
              : 'Paper Simulation · Solana Devnet Read-Only'}
          </div>
          <p className="text-xs text-[var(--cx-subtle)]">
            {commitmentRows.length > 0
              ? `${commitmentRows.length} active plan${commitmentRows.length === 1 ? '' : 's'} ready. Pick a plan in Trade or walk through a guided practice trade.`
              : 'New to LEDGER? Try a guided practice trade from plan to review, or commit your first setup.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onStartPractice && (
            <button
              type="button"
              onClick={onStartPractice}
              className="cx-pill cx-pill-btn on !py-1.5 !px-3.5 text-xs"
            >
              Try a practice trade
            </button>
          )}
          <button
            type="button"
            onClick={() => onPage('Commit')}
            className="cx-pill cx-pill-btn !py-1.5 !px-3.5 text-xs"
          >
            New plan
          </button>
          <button
            type="button"
            onClick={() => onPage('Trade')}
            className="cx-pill cx-pill-btn !py-1.5 !px-3.5 text-xs"
          >
            Open Trade
          </button>
        </div>
      </section>
    </div>
  );
}
