import type { Paper } from '../paper';

export type EquityRange = '1D' | '1W' | '1M' | 'All';
type BalancePoint = { time: number; value: number };

// Reconstruct realized balance from actual closes and separately logged virtual funding.
export function balanceHistory(paper: Paper): BalancePoint[] {
  const ids = new Set(paper.positions.map(p => p.id));
  const closes = paper.events.filter(e => e.kind === 'close' && ids.has(e.position) && Number.isFinite(Date.parse(e.at)))
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const positions=new Map(paper.positions.map(p=>[p.id,p]));
  const changes=[...closes.map(e=>{const p=positions.get(e.position)!;return {time:Date.parse(e.at),delta:(e.price-p.entry)*e.size*(p.plan.side==='long'?1:-1)};}),...(paper.funding??[]).map(e=>({time:Date.parse(e.at),delta:e.delta}))].sort((a,b)=>a.time-b.time);
  let value=paper.equity-changes.reduce((sum,e)=>sum+e.delta,0);
  return [{time:-Infinity,value},...changes.map(e=>({time:e.time,value:value+=e.delta}))];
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
