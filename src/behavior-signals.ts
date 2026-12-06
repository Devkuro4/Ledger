import type { Execution } from './engine.ts';
// One definition for Journal, Mirror, Lantern, Progress and the entry ticket.
// Only compare recorded closes that precede the entry, on the same source/account.
export function priorClose(rows: Execution[], entry: Pick<Execution,'id'|'source'|'accountId'|'openedAt'>) {
  const at = Date.parse(entry.openedAt);
  if (!Number.isFinite(at)) return undefined;
  return rows.filter(e => e.id !== entry.id && e.source === entry.source && e.accountId === entry.accountId && e.closedAt && Date.parse(e.closedAt) <= at)
    .sort((a,b) => Date.parse(b.closedAt!) - Date.parse(a.closedAt!) || a.id.localeCompare(b.id))[0];
}
export function entrySignal(rows: Execution[], entry: Pick<Execution,'id'|'source'|'accountId'|'openedAt'|'market'|'size'>) {
  const prior = priorClose(rows, entry);
  if (!prior || typeof prior.pnl !== 'number' || !Number.isFinite(prior.pnl) || prior.pnl >= 0) return null;
  const minutes = (Date.parse(entry.openedAt) - Date.parse(prior.closedAt!)) / 60000;
  const comparable = prior.market === entry.market && Number.isFinite(prior.size) && prior.size > 0 && Number.isFinite(entry.size) && entry.size > 0;
  return { priorId: prior.id, minutes, rapid: minutes <= 15, comparable, larger: comparable && entry.size > prior.size * 1.005 };
}
export function signalText(signal: NonNullable<ReturnType<typeof entrySignal>>) {
  return [signal.rapid ? `Re-entry ${signal.minutes.toFixed(1)} minutes after a recorded loss` : '', signal.larger ? 'Larger same-market position after a recorded loss' : ''].filter(Boolean);
}
export function behaviorSignals(rows: Execution[]) {
  const signals = rows.flatMap(e => { const signal=entrySignal(rows,e); return signal ? [{ executionId:e.id, ...signal }] : []; });
  return { signals, rapid:signals.filter(s=>s.rapid).length, lossOpportunities:signals.length, largerAfterLoss:signals.filter(s=>s.larger).length, comparableAfterLoss:signals.filter(s=>s.comparable).length };
}
