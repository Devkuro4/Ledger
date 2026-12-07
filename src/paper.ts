import {timingWarnings} from './guard-model.ts';
import {bounds} from './commit-model.ts';
import {guard,validatePlan} from './engine.ts';
import type {Plan,Rules,Execution} from './engine.ts';
export type Position={id:string;plan:Plan;openedAt:string;entry:number;remaining:number;closedSize:number;exitValue:number;pnl:number;status:'open'|'closed';closedAt?:string;exitReason?:'stop'|'target'|'manual';partialManual?:boolean;direct?:true};
export type Funding={id:string;at:string;delta:number};
export type Paper={funding?:Funding[];equity:number;positions:Position[];events:{at:string;position:string;kind:string;price:number;size:number}[]};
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
// For direct positions only, a zero stop or target means that protection was not set.
// This internal order snapshot is never appended to the commitment journal.
// Small initial notional, never one whole coin by default on expensive markets.
export function suggestedDirectQuantity(book:Paper,price:number):number {
 const available=Math.max(0,book.equity-book.positions.filter(p=>p.status==='open').reduce((sum,p)=>sum+p.entry*p.remaining/p.plan.leverage,0));
 return positive(price)&&positive(available)?Math.floor(Math.min(100,available*0.1)/price*1e8)/1e8:0;
}
export function directPlan(order:{id:string;market:string;side:Plan['side'];price:number;size:number;leverage:number;stop?:number;target?:number;at:string}):Plan {
 const stop=order.stop??0,target=order.target??0;
 if(!['SOL-PERP','BTC-PERP','ETH-PERP'].includes(order.market)||!['long','short'].includes(order.side)||!Number.isFinite(Date.parse(order.at))||!order.id||!positive(order.size)||!positive(order.price)||!Number.isFinite(order.leverage)||order.leverage<1||order.leverage>100)throw Error('Invalid paper order');
 if(!Number.isFinite(stop)||stop<0||!Number.isFinite(target)||target<0||stop>0&&(order.side==='long'?stop>=order.price:stop<=order.price)||target>0&&(order.side==='long'?target<=order.price:target>=order.price))throw Error('Stop and target must be on the correct sides of the fill.');
 return {id:'direct:'+order.id,accountId:'preview',market:order.market,side:order.side,entry:order.price,stop,target,size:order.size,leverage:order.leverage,rationale:'Direct order — no prior commitment',committedAt:new Date(Date.parse(order.at)-1).toISOString()};
}
export function directAssessment(book:Paper,rules:Rules,p:Plan,at:string,ack=false){
 const dailyLoss=book.events.filter(e=>e.kind==='close'&&day(e.at)===day(at)).reduce((sum,e)=>{const pos=book.positions.find(x=>x.id===e.position)!;return sum+Math.max(0,(pos.entry-e.price)*e.size*(pos.plan.side==='long'?1:-1));},0);
 // Direct paper orders never require a commitment; other Guard limits still apply.
 const base=guard({...rules,requirePlan:false},{action:'increase',native:true,equity:book.equity,dailyLoss,tradeCount:book.positions.filter(x=>day(x.openedAt)===day(at)).length});
 const violations=[...base.violations,...timingWarnings(book,rules,at)],unknown=base.unknown.filter(x=>x!=='Leverage'&&x!=='Risk');
 if(p.leverage>rules.maxLeverage)violations.push('Leverage limit');
 if(p.stop===0)unknown.push('Risk (no stop set)');
 else if(!positive(book.equity)||Math.abs(p.entry-p.stop)*p.size/book.equity*100>rules.maxRiskPct)violations.push('Risk limit');
 return {violations,unknown,hard:false,allowed:rules.mode==='observer'||(!violations.length&&!unknown.length)||(rules.mode==='coach'&&ack)};
}
export function openDirect(book:Paper,rules:Rules,p:Plan,id:string,at:string,ack=false){
 if(book.positions.some(x=>x.id===id))throw Error('Duplicate order');
 const validated=directPlan({id,market:p.market,side:p.side,price:p.entry,size:p.size,leverage:p.leverage,stop:p.stop,target:p.target,at});
 const check=directAssessment(book,rules,validated,at,ack);if(!check.allowed)throw Error([...check.violations,...check.unknown].join('; '));
 const margin=p.entry*p.size/p.leverage,reserved=book.positions.filter(x=>x.status==='open').reduce((sum,x)=>sum+x.entry*x.remaining/x.plan.leverage,0);
 if(!positive(margin)||margin>book.equity-reserved)throw Error('Insufficient simulated collateral');
 return {...book,positions:[...book.positions,{id,plan:validated,openedAt:at,entry:p.entry,remaining:p.size,closedSize:0,exitValue:0,pnl:0,status:'open' as const,direct:true as const}],events:[...book.events,{at,position:id,kind:'open',price:p.entry,size:p.size}]};
}
export function validateDirectSnapshot(p:Position):boolean{try{const expected=directPlan({id:p.id,market:p.plan.market,side:p.plan.side,price:p.entry,size:p.plan.size,leverage:p.plan.leverage,stop:p.plan.stop,target:p.plan.target,at:p.openedAt});return Object.keys(expected).every(k=>expected[k as keyof Plan]===p.plan[k as keyof Plan]);}catch{return false;}}
export function changePaperBalance(book:Paper,id:string,amount:number,at:string):Paper {
 if(book.funding?.some(e=>e.id===id))return book;
 if(!id||!Number.isFinite(Date.parse(at))||!Number.isFinite(amount)||amount<0||amount>100000000||Math.round(amount*100)!==amount*100&&Math.abs(Math.round(amount*100)-amount*100)>1e-7)throw Error('Enter a virtual balance between $0 and $100,000,000 (up to two decimals).');
 if(book.positions.some(p=>p.status==='open'))throw Error('Close open positions before changing the virtual balance.');
 if(amount===book.equity)return book;
 if((book.funding?.length??0)>=1000)throw Error('Virtual balance history limit reached.');
 return {...book,equity:amount,funding:[...(book.funding??[]),{id,at,delta:amount-book.equity}]};
}
export function closePaper(book:Paper,id:string,price:number,size:number,now:string,reason:'stop'|'target'|'manual'='manual'):Paper{const p=book.positions.find(x=>x.id===id);if(!p||p.status!=='open'||!positive(price)||!positive(size)||size>p.remaining||!Number.isFinite(Date.parse(now))||Date.parse(now)<Date.parse(p.openedAt))throw Error('Invalid reduction');const pnl=(price-p.entry)*size*(p.plan.side==='long'?1:-1);const remaining=Math.max(0,p.remaining-size);const next:Position={...p,remaining,closedSize:p.closedSize+size,exitValue:p.exitValue+price*size,pnl:p.pnl+pnl,status:remaining===0?'closed':'open',partialManual:!!p.partialManual||(reason==='manual'&&remaining>0),...(remaining===0?{closedAt:now,exitReason:reason}:{})};return {...book,equity:book.equity+pnl,positions:book.positions.map(x=>x.id===id?next:x),events:[...book.events,{at:now,position:id,kind:'close',price,size}]};}
export function tick(book:Paper,market:string,price:number,now:string,positionId?:string){if(!positive(price))throw Error('Invalid simulated quote');let b=book;for(const p of book.positions.filter(x=>x.status==='open'&&x.plan.market===market&&(positionId===undefined||x.id===positionId))){const long=p.plan.side==='long';const stop=p.plan.stop>0&&(long?price<=p.plan.stop:price>=p.plan.stop);const target=p.plan.target>0&&(long?price>=p.plan.target:price<=p.plan.target);if(stop||target)b=closePaper(b,p.id,price,p.remaining,now,stop?'stop':'target');}return b;}
export function closedExecutions(book:Paper):Execution[]{return book.positions.filter(p=>p.status==='closed').map(p=>({id:p.id,...(p.direct?{matchOverride:null,...(p.plan.stop>0?{reportedStop:p.plan.stop}:{})}:{planId:p.plan.id}),accountId:p.plan.accountId,market:p.plan.market,side:p.plan.side,openedAt:p.openedAt,closedAt:p.closedAt,entry:p.entry,size:p.plan.size,leverage:p.plan.leverage,exit:p.exitValue/p.closedSize,pnl:p.pnl,exitEvidence:p.partialManual?'unknown':p.exitReason,source:'simulation'}));}
