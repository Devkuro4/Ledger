import type { Plan, Execution } from './engine';
import type { Paper, Position } from './paper';
import type { Workspace } from './workspace';
import { freshGuard, updateGuard } from './guard-model';
import { plannedMetrics } from './commit-model';

function withRiskLimit(p: Omit<Plan, 'riskLimit'>): Plan {
  const m = plannedMetrics(p as Plan);
  return {
    ...p,
    riskLimit: Math.max(1, Math.ceil((m.risk ?? 25) * 100) / 100),
  };
}

export function createPreviewSeed(now = Date.now()): { workspace: Workspace; paper: Paper } {
  const iso = (offsetMs: number) => new Date(now + offsetMs).toISOString();
  const hr = 3600000;
  const day = 86400000;

  // Top 3 visible commitments in Overview ("Locked 18h", "Open", "Closed")
  const ethClosedPlan: Plan = withRiskLimit({
    id: 'plan-eth-closed',
    accountId: 'preview',
    platform: 'simulation',
    market: 'ETH-PERP',
    side: 'long',
    entry: 3600,
    entryMin: 3580,
    entryMax: 3620,
    stop: 3520,
    target: 3800,
    size: 1.5,
    leverage: 3,
    rationale: 'Trend continuation breakout',
    committedAt: iso(-1.4 * day),
    mood: 'focused',
    setup: 'VWAP reclaim',
  });

  const btcOpenPlan: Plan = withRiskLimit({
    id: 'plan-btc-open',
    accountId: 'preview',
    platform: 'simulation',
    market: 'BTC-PERP',
    side: 'short',
    entry: 97800,
    entryMin: 97500,
    entryMax: 98000,
    stop: 99000,
    target: 95000,
    size: 0.0092,
    leverage: 3,
    rationale: 'Resistance rejection at weekly high',
    committedAt: iso(-12 * hr),
    expiresAt: iso(12 * hr),
    mood: 'calm',
    setup: 'Weekly high fade',
  });

  const solActivePlan: Plan = withRiskLimit({
    id: 'plan-sol-active',
    accountId: 'preview',
    platform: 'simulation',
    market: 'SOL-PERP',
    side: 'long',
    entry: 150,
    entryMin: 150,
    entryMax: 150,
    stop: 147,
    target: 159,
    size: 1,
    leverage: 3,
    rationale: 'Reclaim of range low',
    committedAt: iso(-6 * hr),
    expiresAt: iso(18 * hr),
    mood: 'focused',
    setup: 'Range reclaim',
  });

  const ethExpPlan: Plan = withRiskLimit({
    id: 'plan-eth-exp',
    accountId: 'preview',
    platform: 'simulation',
    market: 'ETH-PERP',
    side: 'long',
    entry: 3640,
    entryMin: 3620,
    entryMax: 3660,
    stop: 3560,
    target: 3820,
    size: 0.14,
    leverage: 2,
    rationale: 'Higher low structure',
    committedAt: iso(-27 * hr),
    mood: 'calm',
  });

  const solExpPlan: Plan = withRiskLimit({
    id: 'plan-sol-exp',
    accountId: 'preview',
    platform: 'simulation',
    market: 'SOL-PERP',
    side: 'long',
    entry: 152.4,
    entryMin: 152,
    entryMax: 153,
    stop: 149,
    target: 162,
    size: 12.6,
    leverage: 3,
    rationale: 'Momentum continuation',
    committedAt: iso(-3 * hr),
    mood: 'focused',
  });

  const solTodayPlan: Plan = withRiskLimit({
    id: 'plan-sol-today',
    accountId: 'preview',
    platform: 'simulation',
    market: 'SOL-PERP',
    side: 'long',
    entry: 150,
    entryMin: 149.8,
    entryMax: 150.2,
    stop: 147,
    target: 159,
    size: 1,
    leverage: 3,
    rationale: 'Range low bounce',
    committedAt: iso(-5 * hr),
    mood: 'focused',
  });

  // Historical plans & executions:
  // Older 5 deviations mostly on Exit (3x 75%, 2x 50%), followed by 5+1 adherent = 6-trade streak -> avg 82, focus = Exit
  const earlierSpecs: Array<{
    id: string;
    market: string;
    side: 'long' | 'short';
    entry: number;
    stop: number;
    target: number;
    size: number;
    lev: number;
    execEntry: number;
    execSize: number;
    execLev: number;
    execExit: number;
    exitEv: 'target' | 'stop';
    pnl: number;
    offsetDays: number;
  }> = [
    { id: 'h1', market: 'SOL-PERP', side: 'long', entry: 138, stop: 135, target: 146, size: 5, lev: 3, execEntry: 138.1, execSize: 5, execLev: 3, execExit: 143, exitEv: 'target', pnl: 24.5, offsetDays: 9.5 },
    { id: 'h2', market: 'BTC-PERP', side: 'short', entry: 96500, stop: 97400, target: 94800, size: 0.05, lev: 3, execEntry: 97100, execSize: 0.05, execLev: 3, execExit: 96200, exitEv: 'target', pnl: 45, offsetDays: 8.5 },
    { id: 'h3', market: 'SOL-PERP', side: 'long', entry: 140, stop: 137, target: 147, size: 4, lev: 3, execEntry: 140, execSize: 4, execLev: 3, execExit: 144, exitEv: 'target', pnl: 16, offsetDays: 7.5 },
    { id: 'h4', market: 'ETH-PERP', side: 'long', entry: 3480, stop: 3420, target: 3600, size: 1, lev: 3, execEntry: 3482, execSize: 1.4, execLev: 3, execExit: 3440, exitEv: 'stop', pnl: -58.8, offsetDays: 6.5 },
    { id: 'h5', market: 'BTC-PERP', side: 'short', entry: 97000, stop: 97800, target: 95200, size: 0.1, lev: 2, execEntry: 97000, execSize: 0.1, execLev: 2, execExit: 96400, exitEv: 'target', pnl: 60, offsetDays: 5.2 },
    // 5 adherent trades (+ ethClosedPlan = 6 streak)
    { id: 's1', market: 'SOL-PERP', side: 'long', entry: 142, stop: 139, target: 150, size: 4, lev: 3, execEntry: 142.1, execSize: 4, execLev: 3, execExit: 150, exitEv: 'target', pnl: 31.6, offsetDays: 4.4 },
    { id: 's2', market: 'ETH-PERP', side: 'long', entry: 3500, stop: 3440, target: 3620, size: 0.5, lev: 2, execEntry: 3502, execSize: 0.5, execLev: 2, execExit: 3620, exitEv: 'target', pnl: 59, offsetDays: 3.6 },
    { id: 's3', market: 'SOL-PERP', side: 'long', entry: 145, stop: 142, target: 153, size: 4, lev: 3, execEntry: 145, execSize: 4, execLev: 3, execExit: 153, exitEv: 'target', pnl: 32, offsetDays: 2.9 },
    { id: 's4', market: 'BTC-PERP', side: 'long', entry: 95500, stop: 94700, target: 97100, size: 0.04, lev: 3, execEntry: 95520, execSize: 0.04, execLev: 3, execExit: 97100, exitEv: 'target', pnl: 63.2, offsetDays: 2.2 },
    { id: 's5', market: 'SOL-PERP', side: 'long', entry: 148, stop: 145, target: 156, size: 4, lev: 3, execEntry: 148.1, execSize: 4, execLev: 3, execExit: 156, exitEv: 'target', pnl: 31.6, offsetDays: 1.7 },
  ];

  const histPlans: Plan[] = earlierSpecs.map((s) =>
    withRiskLimit({
      id: `plan-${s.id}`,
      accountId: 'preview',
      platform: 'simulation',
      market: s.market,
      side: s.side,
      entry: s.entry,
      entryMin: s.entry * 0.999,
      entryMax: s.entry * 1.001,
      stop: s.stop,
      target: s.target,
      size: s.size,
      leverage: s.lev,
      rationale: 'Structured session setup',
      committedAt: iso(-(s.offsetDays + 0.05) * day),
      mood: 'focused',
    })
  );

  const histExecutions: Execution[] = earlierSpecs.map((s, idx) => ({
    id: `exec-${s.id}`,
    planId: histPlans[idx].id,
    accountId: 'preview',
    market: s.market,
    side: s.side,
    openedAt: iso(-s.offsetDays * day),
    closedAt: iso(-(s.offsetDays - 0.1) * day),
    entry: s.execEntry,
    size: s.execSize,
    leverage: s.execLev,
    exit: s.execExit,
    pnl: s.pnl,
    exitEvidence: s.exitEv,
    source: 'simulation',
  }));

  const ethExec: Execution = {
    id: 'exec-eth-yday',
    planId: ethClosedPlan.id,
    accountId: 'preview',
    market: 'ETH-PERP',
    side: 'long',
    openedAt: iso(-1.2 * day),
    closedAt: iso(-1.1 * day),
    entry: 3602,
    size: 1.5,
    leverage: 3,
    exit: 3800,
    pnl: 297,
    exitEvidence: 'target',
    source: 'simulation',
  };

  // Manual close without verified stop/target -> 3/4 checks pass, preserves 6-trade streak
  const solTodayExec: Execution = {
    id: 'exec-sol-today',
    planId: solTodayPlan.id,
    accountId: 'preview',
    market: 'SOL-PERP',
    side: 'long',
    openedAt: iso(-4 * hr),
    closedAt: iso(-3 * hr),
    entry: 150.12,
    size: 1,
    leverage: 3,
    exit: 148.6,
    pnl: -1.52,
    exitEvidence: 'unknown',
    source: 'simulation',
  };

  const executions: Execution[] = [...histExecutions, ethExec, solTodayExec];

  const closedSimPositions: Position[] = earlierSpecs.map((s, idx) => ({
    id: `pos-${s.id}`,
    plan: histPlans[idx],
    openedAt: iso(-s.offsetDays * day),
    closedAt: iso(-(s.offsetDays - 0.1) * day),
    entry: s.execEntry,
    remaining: 0,
    closedSize: s.execSize,
    exitValue: s.execExit * s.execSize,
    pnl: s.pnl,
    status: 'closed',
    exitReason: s.exitEv,
  }));

  // 1W equity curve deltas sum to +420.50 so 1W starts cleanly at $10,000.00 -> $10,420.50
  const curveSpecs: Array<{ pos: Position; closePrice: number; closeAt: string }> = [
    { pos: closedSimPositions[3], closePrice: 3440, closeAt: iso(-6.4 * day) }, // -58.80
    { pos: closedSimPositions[4], closePrice: 96400, closeAt: iso(-5.1 * day) }, // +60.00
    { pos: closedSimPositions[5], closePrice: 150, closeAt: iso(-4.3 * day) }, // +31.60
    { pos: closedSimPositions[6], closePrice: 3620, closeAt: iso(-3.5 * day) }, // +59.00
    { pos: closedSimPositions[7], closePrice: 153, closeAt: iso(-2.8 * day) }, // +32.00
    { pos: closedSimPositions[8], closePrice: 97100, closeAt: iso(-2.1 * day) }, // +63.20
    {
      pos: {
        id: 'pos-eth-yday',
        plan: ethClosedPlan,
        openedAt: iso(-1.2 * day),
        closedAt: iso(-1.1 * day),
        entry: 3602,
        remaining: 0,
        closedSize: 1.5,
        exitValue: 3800 * 1.5,
        pnl: 297,
        status: 'closed',
        exitReason: 'target',
      },
      closePrice: 3800,
      closeAt: iso(-1.1 * day),
    },
    {
      pos: {
        id: 'pos-sol-today',
        plan: solTodayPlan,
        openedAt: iso(-4 * hr),
        closedAt: iso(-3 * hr),
        entry: 150.12,
        remaining: 0,
        closedSize: 1,
        exitValue: 148.6,
        pnl: -1.52,
        status: 'closed',
        exitReason: 'manual',
      },
      closePrice: 148.6,
      closeAt: iso(-3 * hr),
    },
  ];
  // Check exact sum of curveSpecs deltas: -58.8 + 60 + 31.6 + 59 + 32 + 63.2 + 297 - 1.52 = 482.48 -> normalize first delta in curveSpecs[0] by adjusting its position entry cleanly so 1W delta == +420.50:
  // Need -61.98 lower -> -58.8 - 61.98 = -120.78 -> closePrice 3440 - 61.98/1.4 = 3395.73 -> entry=3482, diff*1.4 = -120.78
  curveSpecs[0] = {
    ...curveSpecs[0],
    pos: { ...curveSpecs[0].pos, pnl: -120.78 },
    closePrice: 3395.7285714285713,
  };

  // Open positions sized for ~58% SOL, 27% BTC, 15% ETH exposure
  const openPositions: Position[] = [
    {
      id: 'pos-sol-exp',
      plan: solExpPlan,
      openedAt: iso(-2 * hr),
      entry: 152.4,
      remaining: 12.6,
      closedSize: 0,
      exitValue: 0,
      pnl: 0,
      status: 'open',
    },
    {
      id: 'pos-btc-exp',
      plan: btcOpenPlan,
      openedAt: iso(-11 * hr),
      entry: 97310,
      remaining: 0.0092,
      closedSize: 0,
      exitValue: 0,
      pnl: 0,
      status: 'open',
    },
    {
      id: 'pos-eth-exp',
      plan: ethExpPlan,
      openedAt: iso(-26 * hr),
      entry: 3640,
      remaining: 0.14,
      closedSize: 0,
      exitValue: 0,
      pnl: 0,
      status: 'open',
    },
  ];

  const baseGuard = freshGuard();
  const strictRules = {
    ...baseGuard.rules,
    mode: 'strict' as const,
    maxLeverage: 5,
    maxRiskPct: 5,
    maxDailyLossPct: 5,
    maxTrades: 5,
  };
  const guardState = updateGuard(baseGuard, strictRules, 0, now, 18);

  const paperPositions: Position[] = [
    ...closedSimPositions.slice(0, 3),
    ...curveSpecs.map((c) => c.pos),
    ...openPositions,
  ];

  const paperEvents: Paper['events'] = curveSpecs.map((c) => ({
    at: c.closeAt,
    position: c.pos.id,
    kind: 'close',
    price: c.closePrice,
    size: c.pos.closedSize,
  }));

  const paper: Paper = {
    equity: 10420.5,
    positions: paperPositions,
    events: paperEvents,
  };

  const workspace: Workspace = {
    profile: {
      display_name: 'Trader',
      trading_mode: 'both',
      experience: 'intermediate',
      goal: 'Honor committed stops without moving invalidation levels.',
    },
    plans: [
      ...histPlans,
      solTodayPlan,
      solExpPlan,
      ethExpPlan,
      ethClosedPlan,
      btcOpenPlan,
      solActivePlan,
    ],
    executions,
    rules: strictRules,
    guardState,
    recovery: {
      active: false,
      notes: '',
      completed: [],
    },
    reviewSettings: { tolerancePct: 0.5 },
  };

  return { workspace, paper };
}
