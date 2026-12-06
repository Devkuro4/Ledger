import {timingWarnings} from './guard-model.ts';
import {bounds} from './commit-model.ts';
import {guard,validatePlan} from './engine.ts';
import type {Plan,Rules,Execution} from './engine.ts';
export type Position={id:string;plan:Plan;openedAt:string;entry:number;remaining:number;closedSize:number;exitValue:number;pnl:number;status:'open'|'closed';closedAt?:string;exitReason?:'stop'|'target'|'manual';partialManual?:boolean};
export type Paper={equity:number;positions:Position[];events:{at:string;position:string;kind:string;price:number;size:number}[]};
const pointEntry=(p:Plan)=>p.entryMin===undefined&&p.entryMax===undefined||bounds(p)[0]===bounds(p)[1];
export const fillBounds=(p:Plan)=>[bounds(p)[0]*(pointEntry(p)?0.995:1),bounds(p)[1]*(pointEntry(p)?1.005:1)] as const;
export const freshPaper=():Paper=>({equity:1000,positions:[],events:[]});
const positive=(n:number)=>Number.isFinite(n)&&n>0;
const day=(s:string)=>s.slice(0,10);
export function assessment(book:Paper,rules:Rules,p:Plan,now:string,ack=false){const dailyLoss=book.events.filter(e=>e.kind==='close'&&day(e.at)===day(now)).reduce((sum,e)=>{const pos=book.positions.find(x=>x.id===e.position)!;return sum+Math.max(0,(pos.entry-e.price)*e.size*(pos.plan.side==='long'?1:-1));},0);const result=guard(rules,{action:'increase',native:true,plan:p,equity:book.equity,dailyLoss,tradeCount:book.positions.filter(x=>day(x.openedAt)===day(now)).length,acknowledged:ack});const violations=[...result.violations,...timingWarnings(book,rules,now)];return {...result,violations,allowed:rules.mode==='observer'||(!violations.length&&!result.unknown.length)||(rules.mode==='coach'&&ack)};}
// Recheck the actual proposed fill without rewriting the immutable commitment.
export function fillAssessment(book:Paper,rules:Rules,plan:Plan,price:number,now:string,ack=false){
 const base=assessment(book,rules,plan,now,false);const violations=[...base.violations];
 const add=(message:string)=>{if(!violations.includes(message))violations.push(message);};
 if(!positive(price))add('Invalid fill price');
 else{
  if(price<fillBounds(plan)[0]||price>fillBounds(plan)[1])add('Price moved outside planned entry tolerance');
  if(!(plan.side==='long'?plan.stop<price&&price<plan.target:plan.target<price&&price<plan.stop))add('Fill crosses planned stop or target');
  const risk=Math.abs(price-plan.stop)*plan.size;
  if(!positive(book.equity)||!Number.isFinite(risk)||risk/book.equity*100>rules.maxRiskPct)add('Risk limit');
  if(plan.riskLimit!==undefined&&risk>plan.riskLimit+1e-9)add('Planned risk limit');
 }
 const hard=violations.some(v=>['Invalid fill price','Price moved outside planned entry tolerance','Fill crosses planned stop or target','Planned risk limit'].includes(v));
 return {...base,violations,hard,allowed:!hard&&(rules.mode==='observer'||(!violations.length&&!base.unknown.length)||(rules.mode==='coach'&&ack))};
}
export function openPaper(book:Paper,rules:Rules,plan:Plan,price:number,id:string,now:string,ack=false,recovery=false):Paper{if(recovery)throw Error('Recovery pause active');if(plan.draft||(plan.platform&&plan.platform!=='simulation')||plan.cancelledAt||validatePlan(plan).length||!positive(price)||!id||!Number.isFinite(Date.parse(now))||Date.parse(now)<=Date.parse(plan.committedAt))throw Error('Invalid order');if(book.positions.some(x=>x.id===id||x.plan.id===plan.id))throw Error('Plan already used or duplicate order');const g=fillAssessment(book,rules,plan,price,now,ack);if(!g.allowed)throw Error([...g.violations,...g.unknown].join('; '));if(price<fillBounds(plan)[0]||price>fillBounds(plan)[1])throw Error('Price moved outside planned entry tolerance; create a new plan');const margin=price*plan.size/plan.leverage;const reserved=book.positions.filter(x=>x.status==='open').reduce((s,x)=>s+x.entry*x.remaining/x.plan.leverage,0);if(!Number.isFinite(margin)||margin>book.equity-reserved)throw Error('Insufficient simulated collateral');return {...book,positions:[...book.positions,{id,plan:{...plan},openedAt:now,entry:price,remaining:plan.size,closedSize:0,exitValue:0,pnl:0,status:'open'}],events:[...book.events,{at:now,position:id,kind:'open',price,size:plan.size}]};}
export function closePaper(book:Paper,id:string,price:number,size:number,now:string,reason:'stop'|'target'|'manual'='manual'):Paper{const p=book.positions.find(x=>x.id===id);if(!p||p.status!=='open'||!positive(price)||!positive(size)||size>p.remaining||!Number.isFinite(Date.parse(now))||Date.parse(now)<Date.parse(p.openedAt))throw Error('Invalid reduction');const pnl=(price-p.entry)*size*(p.plan.side==='long'?1:-1);const remaining=Math.max(0,p.remaining-size);const next:Position={...p,remaining,closedSize:p.closedSize+size,exitValue:p.exitValue+price*size,pnl:p.pnl+pnl,status:remaining===0?'closed':'open',partialManual:!!p.partialManual||(reason==='manual'&&remaining>0),...(remaining===0?{closedAt:now,exitReason:reason}:{})};return {...book,equity:book.equity+pnl,positions:book.positions.map(x=>x.id===id?next:x),events:[...book.events,{at:now,position:id,kind:'close',price,size}]};}
export function tick(book:Paper,market:string,price:number,now:string,positionId?:string){if(!positive(price))throw Error('Invalid simulated quote');let b=book;for(const p of book.positions.filter(x=>x.status==='open'&&x.plan.market===market&&(positionId===undefined||x.id===positionId))){const long=p.plan.side==='long';const stop=long?price<=p.plan.stop:price>=p.plan.stop;const target=long?price>=p.plan.target:price<=p.plan.target;if(stop||target)b=closePaper(b,p.id,price,p.remaining,now,stop?'stop':'target');}return b;}
export function closedExecutions(book:Paper):Execution[]{return book.positions.filter(p=>p.status==='closed').map(p=>({id:p.id,planId:p.plan.id,accountId:p.plan.accountId,market:p.plan.market,side:p.plan.side,openedAt:p.openedAt,closedAt:p.closedAt,entry:p.entry,size:p.plan.size,leverage:p.plan.leverage,exit:p.exitValue/p.closedSize,pnl:p.pnl,exitEvidence:p.partialManual?'unknown':p.exitReason,source:'simulation'}));}
