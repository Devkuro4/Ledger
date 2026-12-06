import {spotStats} from './market-ribbon-model.ts';
import type {SpotStats} from './market-ribbon-model.ts';
import type {Paper,Position} from './paper.ts';
export const products={'SOL-PERP':'SOL-USD','BTC-PERP':'BTC-USD','ETH-PERP':'ETH-USD'} as const;
export type Quote={price:number;time:number;stats?:SpotStats};
export type Quotes=Record<string,Quote>;
export function parseTicker(raw:unknown):{market:string;quote:Quote}|null{if(!raw||typeof raw!=='object')return null;const x=raw as Record<string,unknown>;if(x.type!=='ticker')return null;const market=Object.keys(products).find(k=>products[k as keyof typeof products]===x.product_id);const price=Number(x.price),time=typeof x.time==='string'?Date.parse(x.time):NaN;return market&&Number.isFinite(price)&&price>0&&Number.isFinite(time)?{market,quote:{price,time,stats:spotStats(x)}}:null;}
export function mergeQuote(previous:Quote|undefined, next:Quote):Quote {
 if (!previous || next.time-previous.time>30000 || next.time<previous.time) return next;
 const {open,high,low,volume}=previous.stats??{};
 return {...next,stats:{open,high,low,volume,...next.stats}};
}
export function freshQuote(q:Quote|undefined,now:number){return q&&q.time<=now+5000&&now-q.time<=30000?q:null;}
export function positionValue(p:Position,quotes:Quotes,now:number){const q=freshQuote(quotes[p.plan.market],now);return q?{mark:q.price,pnl:(q.price-p.entry)*p.remaining*(p.plan.side==='long'?1:-1)}:null;}
export function valuation(book:Paper,quotes:Quotes,now:number){const open=book.positions.filter(p=>p.status==='open');const used=open.reduce((s,p)=>s+p.entry*p.remaining/p.plan.leverage,0);const values=open.map(p=>positionValue(p,quotes,now));const pnl=values.some(v=>v===null)?null:values.reduce((s,v)=>s+(v?.pnl??0),0);return {balance:book.equity,used,pnl,equity:pnl===null?null:book.equity+pnl,available:pnl===null?null:book.equity+pnl-used};}
