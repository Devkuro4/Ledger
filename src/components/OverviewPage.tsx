import React, { useMemo, useState } from 'react';
import type { Workspace } from '../workspace';
import type { Paper } from '../paper';
import { reports, summary } from '../workspace';
import { useLivePrices } from '../live-prices';
import { valuation, freshQuote, positionValue } from '../valuation';
import { equitySeries } from '../appearance-model';
import { intelligence } from '../intelligence';
import { freshGuard } from '../guard-model';
import { spotChange } from '../market-ribbon-model';
import { planState } from '../commit-model';

const MARKETS = [
  { id: 'SOL-PERP', symbol: 'SOL', name: 'Solana', fallbackPrice: 152.4, fallbackPct: 1.2 },
  { id: 'BTC-PERP', symbol: 'BTC', name: 'Bitcoin', fallbackPrice: 97310, fallbackPct: 0.4 },
  { id: 'ETH-PERP', symbol: 'ETH', name: 'Ethereum', fallbackPrice: 3640, fallbackPct: -0.8 },
];

const RANGES = [
  { id: '1W', label: '1W', count: 7 },
  { id: '1D', label: '1D', count: 2 },
  { id: '1M', label: '1M', count: 30 },
  { id: 'All', label: 'All', count: 0 },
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

function buildSmoothCurve(points: { value: number }[]): { area: string; line: string; lastY: number; isFlat: boolean } {
  if (!points.length) {
    return {
      area: 'M0 265C120 255 180 200 300 215S470 155 560 168S760 95 860 110S1000 46 1092 34V320H0Z',
      line: 'M0 265C120 255 180 200 300 215S470 155 560 168S760 95 860 110S1000 46 1092 34',
      lastY: 34,
      isFlat: false,
    };
  }
  const vals = points.map((p) => p.value);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  if (points.length === 1 || max - min < 0.01) {
    return {
      area: 'M0 150 L1092 150 V320 H0 Z',
      line: 'M0 150 L1092 150',
      lastY: 150,
      isFlat: true,
    };
  }
  const span = Math.max(max - min, 1);
  const coords = vals.map((val, i) => ({
    x: (i * 1092) / Math.max(1, vals.length - 1),
    y: 30 + ((max - val) / span) * 210,
  }));

  let line = `M${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
  for (let i = 0; i < coords.length - 1; i++) {
    const p0 = coords[Math.max(0, i - 1)];
    const p1 = coords[i];
    const p2 = coords[i + 1];
    const p3 = coords[Math.min(coords.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    line += ` C${cp1x.toFixed(1)} ${cp1y.toFixed(1)} ${cp2x.toFixed(1)} ${cp2y.toFixed(1)} ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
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
  const [activeRange, setActiveRange] = useState<'1W' | '1D' | '1M' | 'All'>('1W');

  const allPoints = useMemo(() => equitySeries(paper), [paper]);
  const selectedRangeObj = RANGES.find((r) => r.id === activeRange) ?? RANGES[0];
  const points = selectedRangeObj.count ? allPoints.slice(-selectedRangeObj.count - 1) : allPoints;
  const curve = useMemo(() => buildSmoothCurve(points), [points]);

  const currentEquity = v.equity ?? v.balance;
  const startVal = points[0]?.value ?? currentEquity;
  const deltaVal = currentEquity - startVal;
  const deltaSign = deltaVal >= 0 ? '+' : '−';
  const deltaPeriodLabel =
    activeRange === '1D' ? 'today' : activeRange === '1W' ? 'this week' : activeRange === '1M' ? 'this month' : 'overall';

  const disciplineScore = stats.score ?? 0;
  const ringCircumference = 251;
  const ringDash = Math.round((disciplineScore / 100) * ringCircumference);

  const exposureSpheres = useMemo(() => {
    const openPositions = paper.positions.filter((p) => p.status === 'open');
    const bySymbol = new Map<string, number>();
    for (const pos of openPositions) {
      const sym = pos.plan.market.replace(/-PERP$/i, '').toUpperCase();
      const pv = positionValue(pos, live.quotes, live.now);
      const notional = Math.max(1, (pv?.mark ?? pos.entry) * pos.remaining);
      bySymbol.set(sym, (bySymbol.get(sym) ?? 0) + notional);
    }
    const entries = Array.from(bySymbol.entries()).sort((a, b) => b[1] - a[1]).slice(0, 3);
    if (!entries.length) {
      return [
        { symbol: 'SOL', pct: 0, market: 'SOL-PERP' },
        { symbol: 'BTC', pct: 0, market: 'BTC-PERP' },
        { symbol: 'ETH', pct: 0, market: 'ETH-PERP' },
      ];
    }
    const total = entries.reduce((acc, [, val]) => acc + val, 0) || 1;
    return entries.map(([sym, val]) => ({
      symbol: sym,
      pct: Math.round((val / total) * 100),
      market: `${sym}-PERP`,
    }));
  }, [paper.positions, live.quotes, live.now]);

  const commitmentRows = useMemo(() => {
    return w.plans
      .slice()
      .reverse()
      .slice(0, 3)
      .map((plan) => {
        const st = planState(plan, w.plans, w.executions, paper.positions);
        let badge = 'Open';
        if (st === 'committed') {
          if (plan.expiresAt) {
            const hrs = Math.max(1, Math.round((Date.parse(plan.expiresAt) - live.now) / 3600000));
            badge = `Locked ${hrs}h`;
          } else {
            badge = 'Locked';
          }
        } else if (st === 'matched') {
          badge = 'Open';
        } else if (st === 'completed') {
          badge = 'Closed';
        } else if (st === 'draft') {
          badge = 'Draft';
        } else {
          badge = st.charAt(0).toUpperCase() + st.slice(1);
        }
        return { plan, badge };
      });
  }, [w.plans, w.executions, paper.positions, live.now]);

  const recentReports = useMemo(() => reports(w).slice(-3).reverse(), [w]);

  const openMarket = (marketId: string) => {
    onSelectMarket?.(marketId);
    onPage('Trade');
  };

  const guardLocked = guard.lockedUntil > live.now;
  const guardModeText = guard.rules.mode.charAt(0).toUpperCase() + guard.rules.mode.slice(1);
  const dotTopPct = `${((curve.lastY / 320) * 100).toFixed(2)}%`;

  return (
    <div className="relative w-full min-h-[calc(100dvh-96px)] flex flex-col justify-between gap-10 overflow-x-clip pb-2">
      {/* Unboxed Edge-to-Edge Equity Wave Layer behind everything */}
      <div
        className="pointer-events-none absolute inset-x-0 top-[145px] sm:top-[165px] bottom-0 w-full select-none z-0"
        aria-hidden="true"
      >
        <div className="relative w-full h-full">
          <svg
            className="block w-full h-full"
            style={{ color: 'var(--cx-text)' }}
            viewBox="0 0 1100 320"
            preserveAspectRatio="none"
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
              <linearGradient id="ov-fill-flat" x1="0" y1="150" x2="0" y2="320" gradientUnits="userSpaceOnUse">
                <stop offset="0" stopColor="var(--cx-text)" stopOpacity=".08" />
                <stop offset="1" stopColor="var(--cx-text)" stopOpacity="0" />
              </linearGradient>
              <filter id="ov-blur" x="-5%" y="-30%" width="110%" height="160%">
                <feGaussianBlur stdDeviation="7" />
              </filter>
            </defs>
            <path d={curve.area} fill={curve.isFlat ? 'url(#ov-fill-flat)' : 'url(#ov-fill)'} />
            <path
              d={curve.line}
              fill="none"
              stroke="currentColor"
              strokeWidth={curve.isFlat ? '4' : '8'}
              opacity={curve.isFlat ? '.2' : '.42'}
              filter="url(#ov-blur)"
            />
            <path
              d={curve.line}
              fill="none"
              stroke={curve.isFlat ? 'var(--cx-muted)' : 'url(#ov-stroke)'}
              strokeOpacity={curve.isFlat ? '.5' : '1'}
              strokeWidth={curve.isFlat ? '2' : '3'}
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          {/* Crisp non-distorted endpoint orb anchored to x=1092/1100 */}
          <span
            className="absolute w-3 h-3 rounded-full"
            style={{
              right: '0.73%',
              top: dotTopPct,
              transform: 'translate(50%, -50%)',
              background: 'var(--cx-text)',
              boxShadow: '0 0 14px var(--cx-text)',
            }}
          />
        </div>
      </div>

      {/* Top Hero Content */}
      <div className="cx-page relative z-10 !mt-4">
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-6 items-start">
          <div className="space-y-3">
            <div className="flex flex-wrap gap-x-6 gap-y-1.5">
              {MARKETS.map(({ id, symbol, fallbackPrice, fallbackPct }) => {
                const quote = freshQuote(live.quotes[id], live.now);
                const price = quote?.price ?? fallbackPrice;
                const chg = quote ? spotChange(quote.price, quote.stats?.open) : fallbackPct;
                const pctStr = chg == null ? '' : ` ${chg >= 0 ? '+' : '−'}${Math.abs(chg).toFixed(1)}%`;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => openMarket(id)}
                    className="cx-m bg-transparent border-0 p-0 text-left cursor-pointer text-[var(--cx-muted)] hover:text-[var(--cx-text)] transition-colors text-[11px]"
                  >
                    {symbol} <b className="text-[var(--cx-text)] font-semibold">{compactPrice(price)}</b>
                    {pctStr}
                  </button>
                );
              })}
            </div>

            <div>
              <div className="cx-k">Paper equity</div>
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

          <div className="cx-float-card flex items-center gap-4 min-h-[128px] lg:mt-3">
            <svg
              width="88"
              height="88"
              viewBox="0 0 96 96"
              role="img"
              aria-label={`Discipline ${stats.score ?? 0} of 100`}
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
                onClick={() => onPage('Guard')}
                className="cx-k bg-transparent border-0 p-0 cursor-pointer hover:underline text-left"
                style={{ color: 'var(--cx-text)' }}
              >
                Guard · {guardModeText} · {guardLocked ? 'locked' : 'open'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Three Floating Responsive Cards Over Open Curve Background */}
      <div className="w-[min(1120px,calc(100%-32px))] mx-auto relative z-10 mt-auto pt-4">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 items-stretch">
          <div className="cx-float-card flex flex-col justify-between min-h-[156px]">
            <div className="cx-k">Exposure</div>
            <div className="flex items-center justify-around gap-3 pt-3 pb-1">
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

          <div className="cx-float-card flex flex-col justify-between min-h-[156px]">
            <div className="cx-k mb-1">Active commitments</div>
            <div className="flex-1 flex flex-col justify-center">
              {commitmentRows.length > 0 ? (
                commitmentRows.map(({ plan, badge }) => (
                  <div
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
                  </div>
                ))
              ) : (
                <div className="py-4 text-xs text-[var(--cx-muted)]">
                  No commitments yet.{' '}
                  <button type="button" onClick={() => onPage('Commit')} className="underline text-[var(--cx-text)] cursor-pointer">
                    Create plan
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="cx-float-card md:col-span-2 lg:col-span-1 flex flex-col justify-between min-h-[156px]">
            <div className="cx-k mb-1">Recent executions · checks passed</div>
            <div className="flex-1 flex flex-col justify-center">
              {recentReports.length > 0 ? (
                recentReports.map(({ execution, result }) => {
                  const checks = result?.checks ?? [];
                  const passed = checks.filter((c) => c.status === 'pass').length;
                  const total = checks.length || 4;
                  return (
                    <div
                      key={execution.id}
                      className="cx-r cursor-pointer hover:opacity-85 transition-opacity"
                      onClick={() => onPage('Mirror')}
                    >
                      <span>
                        {execution.market}
                        <span className="cx-m text-[var(--cx-muted)]">
                          {' '}
                          {relativeDayLabel(execution.openedAt)}
                        </span>
                      </span>
                      <span className="cx-m" style={{ color: passed >= 3 ? 'var(--cx-text)' : 'var(--cx-muted)' }}>
                        {passed} / {total}
                      </span>
                    </div>
                  );
                })
              ) : (
                <div className="py-4 text-xs text-[var(--cx-muted)]">
                  No executions recorded yet.{' '}
                  <button type="button" onClick={() => onPage('Trade')} className="underline text-[var(--cx-text)] cursor-pointer">
                    Open Terminal
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
