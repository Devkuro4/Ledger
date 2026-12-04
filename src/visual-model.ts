import type {Execution,Plan} from './engine.ts';
import type {Paper} from './paper.ts';
import {bounds} from './commit-model.ts';
export type VisualEvent={at:string;label:string;price?:number;size?:number};
const validPrice=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n)&&n>0;
export function priceScale(values:unknown[]){const v=values.filter(validPrice);if(!v.length)return null;const lo=Math.min(...v),hi=Math.max(...v),pad=Math.max((hi-lo)*.12,Math.abs(hi)*.0001,1e-9);return {lo:lo-pad,hi:hi+pad};}
export function replayEvents(execution: Execution, plan: Plan | undefined, paper: Paper): VisualEvent[] {
  const events: VisualEvent[] = [];
  if (plan) events.push({ at: plan.committedAt, label: 'Commitment recorded' });
  const fills = execution.source === 'simulation'
    ? paper.events.filter((event) => event.position === execution.id && validPrice(event.price) && ['open', 'close'].includes(event.kind))
    : [];

  if (fills.some((event) => event.kind === 'open')) {
    const closed = Date.parse(execution.closedAt ?? '');
    const exitIndex = fills.reduce((last, event, index) => event.kind === 'close' && Date.parse(event.at) === closed ? index : last, -1);
    fills.forEach((fill, index) => {
      const label = fill.kind === 'open' ? 'Simulated entry' : index === exitIndex ? 'Simulated exit' : 'Simulated reduction';
      events.push({ at: fill.at, label, price: fill.price, size: fill.size });
    });
  } else {
    const simulation = execution.source === 'simulation';
    events.push({ at: execution.openedAt, label: simulation ? 'Recorded simulated entry' : 'Reported entry', price: execution.entry, size: execution.size });
    if (execution.closedAt) events.push({ at: execution.closedAt, label: simulation ? 'Recorded simulated exit' : 'Reported exit', price: execution.exit });
  }
  return events.filter((event) => Number.isFinite(Date.parse(event.at))).sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}
export function planLevels(p:Plan){const [lo,hi]=bounds(p);if(![lo,hi,p.stop,p.target].every(validPrice)||lo>hi||!(p.side==='long'?p.stop<lo&&p.target>hi:p.target<lo&&p.stop>hi))return null;return {lo,hi,stop:p.stop,target:p.target,scale:priceScale([lo,hi,p.stop,p.target])!};}
