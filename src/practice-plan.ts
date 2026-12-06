import { guard, type Plan } from './engine.ts';

export function practicePlan(id: string, now: number): Plan {
  return {
    id,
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
    unitMultiplier: 1,
    riskLimit: 3,
    setup: 'Practice setup',
    rationale: 'Practice setup: reclaim support; exit at $147.',
    committedAt: new Date(now - 5000).toISOString(),
    expiresAt: new Date(now + 24 * 3600000).toISOString(),
  };
}

export function practiceGuard() {
  const plan = { ...practicePlan('practice-guard', Date.now()), size: 5, riskLimit: 15 };
  return guard({ mode: 'strict', maxRiskPct: 1, maxDailyLossPct: 5, maxLeverage: 5, maxTrades: 3, requirePlan: true },
    { action: 'increase', native: true, plan, equity: 1000, dailyLoss: 0, tradeCount: 0 });
}
