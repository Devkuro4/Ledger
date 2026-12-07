import { getBehavior } from './behavioral-ledger.ts';
import { intelligence } from './intelligence.ts';
import { closedExecutions, type Paper, type Position } from './paper.ts';
import { behavior, riskCheck } from './review-model.ts';
import { reports, summary, type Workspace } from './workspace.ts';

export interface LanternOpenTrade {
  market: string;
  side: 'long' | 'short';
  entry: number;
  stop: number;
  target: number;
  size: number;
  initialSize: number;
  leverage: number;
  openedAt: string;
  notional: number;
  direct: boolean;
}

export interface LanternClosedTrade {
  market: string;
  side: 'long' | 'short';
  entry: number;
  exit: number | null;
  pnl: number | null;
  size: number;
  leverage: number | null;
  openedAt: string;
  closedAt: string | null;
  durationSec: number | null;
  exitEvidence: string;
  verdict: string;
  matched: boolean;
  source: string;
}

export interface LanternBehaviorStats {
  totalCheckIns: number;
  avgStress: number | null;
  avgEnergy: number | null;
  avgConfidence: number | null;
  highStressCount: number;
  lowEnergyCount: number;
  latestCheckIn: {
    at: string;
    stress: number;
    energy: number;
    confidence: number;
  } | null;
  sessionsCount: number;
  activeSession: boolean;
  rapidReentries: number;
  lossOpportunities: number;
  largerAfterLoss: number;
  comparableAfterLoss: number;
  leverageExceeded: number;
  violations: number;
  unmatched: number;
  ambiguous: number;
  riskKnown: number;
  riskFailed: number;
  recoveryActive: boolean;
}

export interface LanternTelemetry {
  paperEquity: number | null;
  openCount: number;
  openNotional: number;
  openMarginReserved: number;
  openWithoutStop: number;
  openTrades: LanternOpenTrade[];
  closedCount: number;
  wins: number;
  losses: number;
  breakeven: number;
  winRatePct: number | null;
  totalPnl: number | null;
  avgPnl: number | null;
  bestPnl: number | null;
  worstPnl: number | null;
  manualExits: number;
  stopExits: number;
  targetExits: number;
  closedTrades: LanternClosedTrade[];
  dimensions: { name: string; count: number; score: number | null }[];
  overallScore: number | null;
  streak: number;
  bestStreak: number;
  focus: string | null;
  behavior: LanternBehaviorStats;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const round1 = (n: number) => Math.round(n * 10) / 10;

function mapOpenPosition(p: Position): LanternOpenTrade {
  return {
    market: p.plan.market,
    side: p.plan.side,
    entry: p.entry,
    stop: p.plan.stop,
    target: p.plan.target,
    size: p.remaining,
    initialSize: p.plan.size,
    leverage: p.plan.leverage,
    openedAt: p.openedAt,
    notional: round2(p.entry * p.remaining),
    direct: Boolean(p.direct),
  };
}

/**
 * Builds a bounded, non-PII snapshot of open trades, closed trades, adherence
 * checks, and recorded behavioral/mindset counts for Lantern coaching & visuals.
 * Private IDs, wallet addresses, and free-form rationale notes are excluded.
 */
export function collectLanternTelemetry(w: Workspace, paper?: Paper): LanternTelemetry {
  const intel = intelligence(w);
  const stats = summary(w);
  const b = behavior(w);
  const ledgerBehavior = getBehavior(w);

  const openPositions = (paper?.positions ?? []).filter((p) => p.status === 'open');
  const openTrades = openPositions
    .slice()
    .sort((a, c) => Date.parse(c.openedAt) - Date.parse(a.openedAt))
    .slice(0, 12)
    .map(mapOpenPosition);

  const openNotional = round2(
    openPositions.reduce((sum, p) => sum + p.entry * p.remaining, 0)
  );
  const openMarginReserved = round2(
    openPositions.reduce(
      (sum, p) => sum + (p.plan.leverage > 0 ? (p.entry * p.remaining) / p.plan.leverage : 0),
      0
    )
  );
  const openWithoutStop = openPositions.filter((p) => !p.plan.stop || p.plan.stop <= 0).length;

  // Merge closed paper executions if App hasn't already merged a recent close
  const seenIds = new Set(w.executions.map((e) => e.id));
  const extraClosed = paper ? closedExecutions(paper).filter((e) => !seenIds.has(e.id)) : [];
  const mergedWorkspace: Workspace =
    extraClosed.length > 0 ? { ...w, executions: [...w.executions, ...extraClosed] } : w;

  const allReports = reports(mergedWorkspace);
  const riskRows = allReports.map((r) =>
    riskCheck(
      r.execution,
      r.match.status === 'matched'
        ? mergedWorkspace.plans.find((p) => p.id === r.match.candidates[0])
        : undefined
    )
  );

  const sortedReports = allReports
    .slice()
    .sort(
      (x, y) =>
        Date.parse(y.execution.closedAt || y.execution.openedAt) -
        Date.parse(x.execution.closedAt || x.execution.openedAt)
    );

  const closedTrades: LanternClosedTrade[] = sortedReports.slice(0, 15).map(({ execution: e, match, result }) => {
    const startMs = Date.parse(e.openedAt);
    const endMs = e.closedAt ? Date.parse(e.closedAt) : NaN;
    const durationSec =
      Number.isFinite(startMs) && Number.isFinite(endMs) && endMs >= startMs
        ? Math.round((endMs - startMs) / 1000)
        : null;
    const matchedPlan =
      match.status === 'matched'
        ? mergedWorkspace.plans.find((p) => p.id === match.candidates[0])
        : undefined;
    return {
      market: e.market,
      side: e.side,
      entry: e.entry,
      exit: typeof e.exit === 'number' && Number.isFinite(e.exit) ? e.exit : null,
      pnl: typeof e.pnl === 'number' && Number.isFinite(e.pnl) ? round2(e.pnl) : null,
      size: e.size,
      leverage:
        typeof e.leverage === 'number' && Number.isFinite(e.leverage)
          ? e.leverage
          : (matchedPlan?.leverage ?? null),
      openedAt: e.openedAt,
      closedAt: e.closedAt ?? null,
      durationSec,
      exitEvidence: e.exitEvidence ?? 'unknown',
      verdict: result?.verdict ?? (match.status === 'matched' ? 'incomplete' : match.status),
      matched: match.status === 'matched',
      source: e.source,
    };
  });

  const pnlValues = allReports
    .map((r) => r.execution.pnl)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));

  const wins = pnlValues.filter((v) => v > 0).length;
  const losses = pnlValues.filter((v) => v < 0).length;
  const breakeven = pnlValues.filter((v) => v === 0).length;
  const totalPnl = pnlValues.length ? round2(pnlValues.reduce((s, v) => s + v, 0)) : null;
  const avgPnl = pnlValues.length && totalPnl !== null ? round2(totalPnl / pnlValues.length) : null;
  const bestPnl = pnlValues.length ? round2(Math.max(...pnlValues)) : null;
  const worstPnl = pnlValues.length ? round2(Math.min(...pnlValues)) : null;
  const winRatePct = pnlValues.length ? Math.round((wins / pnlValues.length) * 100) : null;

  const manualExits = allReports.filter((r) => r.execution.exitEvidence === 'manual').length;
  const stopExits = allReports.filter((r) => r.execution.exitEvidence === 'stop').length;
  const targetExits = allReports.filter((r) => r.execution.exitEvidence === 'target').length;

  const checkIns = ledgerBehavior.checkIns
    .slice()
    .sort((a, c) => Date.parse(c.at) - Date.parse(a.at));
  const totalCheckIns = checkIns.length;
  const avgStress = totalCheckIns
    ? round1(checkIns.reduce((s, x) => s + x.stress, 0) / totalCheckIns)
    : null;
  const avgEnergy = totalCheckIns
    ? round1(checkIns.reduce((s, x) => s + x.energy, 0) / totalCheckIns)
    : null;
  const avgConfidence = totalCheckIns
    ? round1(checkIns.reduce((s, x) => s + x.confidence, 0) / totalCheckIns)
    : null;
  const latest = checkIns[0] ?? null;

  return {
    paperEquity: paper ? round2(paper.equity) : null,
    openCount: openPositions.length,
    openNotional,
    openMarginReserved,
    openWithoutStop,
    openTrades,
    closedCount: allReports.length,
    wins,
    losses,
    breakeven,
    winRatePct,
    totalPnl,
    avgPnl,
    bestPnl,
    worstPnl,
    manualExits,
    stopExits,
    targetExits,
    closedTrades,
    dimensions: intel.dimensions,
    overallScore: stats.score,
    streak: intel.streak,
    bestStreak: intel.best,
    focus: intel.focus,
    behavior: {
      totalCheckIns,
      avgStress,
      avgEnergy,
      avgConfidence,
      highStressCount: checkIns.filter((x) => x.stress >= 7).length,
      lowEnergyCount: checkIns.filter((x) => x.energy <= 3).length,
      latestCheckIn: latest
        ? {
            at: latest.at,
            stress: latest.stress,
            energy: latest.energy,
            confidence: latest.confidence,
          }
        : null,
      sessionsCount: ledgerBehavior.sessions.length,
      activeSession: ledgerBehavior.sessions.some((s) => !s.endedAt),
      rapidReentries: b.rapid,
      lossOpportunities: b.lossOpportunities,
      largerAfterLoss: b.largerAfterLoss,
      comparableAfterLoss: b.comparableAfterLoss,
      leverageExceeded: b.leverage,
      violations: b.violations,
      unmatched: b.unmatched,
      ambiguous: b.ambiguous,
      riskKnown: riskRows.filter((r) => r.status !== 'unknown').length,
      riskFailed: riskRows.filter((r) => r.status === 'fail').length,
      recoveryActive: Boolean(w.recovery?.active),
    },
  };
}

/**
 * Produces the strict server payload subset sent when the user grants consent
 * in Lantern chat or review. Zero private notes, plan rationales, or IDs.
 */
export function buildCoachTradeSnapshot(telemetry: LanternTelemetry) {
  return {
    paperEquity: telemetry.paperEquity,
    openCount: telemetry.openCount,
    openWithoutStop: telemetry.openWithoutStop,
    openTrades: telemetry.openTrades.slice(0, 8).map((t) => ({
      market: t.market,
      side: t.side,
      entry: t.entry,
      stop: t.stop,
      target: t.target,
      size: t.size,
      leverage: t.leverage,
      openedAt: t.openedAt,
      direct: t.direct,
    })),
    closedCount: telemetry.closedCount,
    wins: telemetry.wins,
    losses: telemetry.losses,
    winRatePct: telemetry.winRatePct,
    totalPnl: telemetry.totalPnl,
    avgPnl: telemetry.avgPnl,
    manualExits: telemetry.manualExits,
    stopExits: telemetry.stopExits,
    targetExits: telemetry.targetExits,
    closedTrades: telemetry.closedTrades.slice(0, 12).map((t) => ({
      market: t.market,
      side: t.side,
      entry: t.entry,
      exit: t.exit,
      pnl: t.pnl,
      size: t.size,
      leverage: t.leverage,
      openedAt: t.openedAt,
      closedAt: t.closedAt,
      durationSec: t.durationSec,
      exitEvidence: t.exitEvidence,
      verdict: t.verdict,
      source: t.source,
    })),
    behavior: {
      totalCheckIns: telemetry.behavior.totalCheckIns,
      avgStress: telemetry.behavior.avgStress,
      avgEnergy: telemetry.behavior.avgEnergy,
      avgConfidence: telemetry.behavior.avgConfidence,
      highStressCount: telemetry.behavior.highStressCount,
      lowEnergyCount: telemetry.behavior.lowEnergyCount,
      latestCheckIn: telemetry.behavior.latestCheckIn,
      sessionsCount: telemetry.behavior.sessionsCount,
      activeSession: telemetry.behavior.activeSession,
      rapidReentries: telemetry.behavior.rapidReentries,
      lossOpportunities: telemetry.behavior.lossOpportunities,
      largerAfterLoss: telemetry.behavior.largerAfterLoss,
      comparableAfterLoss: telemetry.behavior.comparableAfterLoss,
      leverageExceeded: telemetry.behavior.leverageExceeded,
      violations: telemetry.behavior.violations,
      unmatched: telemetry.behavior.unmatched,
      recoveryActive: telemetry.behavior.recoveryActive,
    },
  };
}

export type VisualTopic = 'trades' | 'behavior' | 'adherence';

/**
 * Removes raw markdown asterisks (*, **), backticks, and heading hashes
 * so Lantern responses always display as clean prose without noisy symbols.
 */
export function sanitizeLanternProse(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/^\s{0,3}#{1,6}\s*/gm, '')
    .replace(/^\s*\*\s+/gm, '• ')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*\n]+)\*/g, '$1')
    .replace(/\*/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Matches user prompt intent (and fallback telemetry availability) to the best
 * contextual SVG illustrations to attach beneath an assistant response.
 */
export function inferVisualTopics(question: string, answer = ''): VisualTopic[] {
  const combined = `${question} ${answer}`.toLowerCase();
  const topics: VisualTopic[] = [];

  if (
    /\b(open|close|closed|trade|trades|position|positions|pnl|profit|loss|win|wins|entry|exit|exits|target|stop|price|portfolio|performance|chart|graph|illustrat|visual)\b/.test(
      combined
    )
  ) {
    topics.push('trades');
  }
  if (
    /\b(behavior|behaviour|habit|habits|pattern|patterns|mood|mindset|stress|energy|confidence|emotion|emotions|feel|feeling|re-entry|reentry|tilt|cooldown|rapid|check-in|checkin|psychology)\b/.test(
      combined
    )
  ) {
    topics.push('behavior');
  }
  if (
    /\b(rule|rules|plan|plans|adherence|score|scores|size|sizing|leverage|risk|streak|discipline|focus|improve|checks)\b/.test(
      combined
    )
  ) {
    topics.push('adherence');
  }

  if (!topics.length) {
    return ['trades', 'adherence'];
  }
  return topics.slice(0, 2);
}
