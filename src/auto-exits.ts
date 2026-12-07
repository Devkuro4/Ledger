import type { Paper } from './paper.ts';
import { freshQuote, type Quotes } from './valuation.ts';
import { tradeMutation, type Journal, type TradeAction } from './account-transactions.ts';

type Tick = Extract<TradeAction, {type:'tick'}>;
// Only observed, fresh quotes after a position's entry can trigger paper exits.
export function pendingPaperExits(book: Paper, quotes: Quotes, now: number): Tick[] {
  return book.positions.flatMap(p => {
    if (p.status !== 'open') return [];
    const q = freshQuote(quotes[p.plan.market], now);
    if (!q || !Number.isFinite(q.price) || q.price <= 0 || !Number.isFinite(q.time) || !Number.isFinite(now)) return [];
    const at = Math.min(now, q.time);
    if (at < Date.parse(p.openedAt)) return [];
    const long = p.plan.side === 'long';
    const stop = p.plan.stop > 0 && (long ? q.price <= p.plan.stop : q.price >= p.plan.stop);
    const target = p.plan.target > 0 && (long ? q.price >= p.plan.target : q.price <= p.plan.target);
    return stop || target ? [{type:'tick',market:p.plan.market,positionId:p.id,price:q.price,at:new Date(at).toISOString()}] : [];
  });
}
// Recheck the latest journal during each optimistic transaction retry.
export function applyPaperExits(j: Journal, ticks: readonly Tick[]): Journal {
  return ticks.reduce((next, t) => {
    const p = next.paper.positions.find(x => x.id === t.positionId);
    if (!p || p.status !== 'open' || p.plan.market !== t.market || Date.parse(t.at) < Date.parse(p.openedAt)) return next;
    return tradeMutation(next,t);
  },j);
}
