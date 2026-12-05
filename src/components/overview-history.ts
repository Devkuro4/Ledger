import type { Paper } from '../paper';
import { equitySeries } from '../appearance-model.ts';

export type EquityRange = '1D' | '1W' | '1M' | 'All';
type BalancePoint = { time: number; value: number };

// equitySeries supplies the same realized P&L calculation used elsewhere in Ledger.
export function balanceHistory(paper: Paper): BalancePoint[] {
  const ids = new Set(paper.positions.map(p => p.id));
  const closes = paper.events.filter(e => e.kind === 'close' && ids.has(e.position) && Number.isFinite(Date.parse(e.at)))
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const values = equitySeries({ ...paper, events: closes });
  return values.map((point, i) => ({ value: point.value, time: i ? Date.parse(closes[i - 1].at) : -Infinity }));
}

export function equityWindow(history: BalancePoint[], range: EquityRange, now: number, equity: number | null) {
  const cutoff = new Date(now);
  if (range === '1M') {
    const day = cutoff.getDate();
    cutoff.setDate(1);
    cutoff.setMonth(cutoff.getMonth() - 1);
    const lastDay = new Date(cutoff.getFullYear(), cutoff.getMonth() + 1, 0).getDate();
    cutoff.setDate(Math.min(day, lastDay));
  } else if (range !== 'All') {
    cutoff.setDate(cutoff.getDate() - (range === '1D' ? 1 : 7));
  }
  const first = range === 'All' ? Math.min(history[1]?.time ?? now, now) : cutoff.getTime();
  let opening = history[0].value;
  const points: BalancePoint[] = [];
  for (const p of history.slice(1)) {
    if (p.time < first) opening = p.value;
    else if (p.time <= now) points.push(p);
  }
  const end = equity ?? points.at(-1)?.value ?? opening;
  return [{ time: first, value: opening }, ...points, { time: now, value: end }];
}
