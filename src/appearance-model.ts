import type {Paper} from './paper.ts';
export function equitySeries(book:Paper){const positions=new Map(book.positions.map(p=>[p.id,p]));const closes=book.events.filter(e=>e.kind==='close'&&positions.has(e.position));const deltas=closes.map(e=>{const p=positions.get(e.position)!;return (e.price-p.entry)*e.size*(p.plan.side==='long'?1:-1)});let balance=book.equity-deltas.reduce((a,b)=>a+b,0);return [{value:balance},...deltas.map(delta=>({value:balance+=delta}))];}
export const validColor=(s:unknown):s is string=>typeof s==='string'&&/^#[0-9a-f]{6}$/i.test(s);
