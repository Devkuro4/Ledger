import test from 'node:test';
import assert from 'node:assert/strict';
import { pendingPaperExits, applyPaperExits } from '../src/auto-exits.ts';
import { freshPaper, directPlan } from '../src/paper.ts';
import type { Position } from '../src/paper.ts';
import { emptyJournal } from '../src/account-transactions.ts';
const now=Date.parse('2026-12-07T10:00:00Z');
const openedAt=new Date(now-60000).toISOString();
const pos=(id:string,side:'long'|'short',market='SOL-PERP',remaining=1):Position=>({id,plan:directPlan({id,market,side,price:100,size:1,leverage:1,stop:side==='long'?95:105,target:side==='long'?110:90,at:openedAt}),openedAt,entry:100,remaining,closedSize:1-remaining,exitValue:100*(1-remaining),pnl:0,status:'open',direct:true});
const book=(...positions:Position[])=>({...freshPaper(),positions});
const q=(price:number,time=now)=>({price,time});
test('long and short automatic exits at exact and crossed limits',()=>{
 for(const [side,price,reason] of [['long',95,'stop'],['long',111,'target'],['short',106,'stop'],['short',90,'target']] as const){
  const j={...emptyJournal(),paper:book(pos(side,side))};
  const ticks=pendingPaperExits(j.paper,{'SOL-PERP':q(price)},now);
  assert.equal(ticks.length,1);
  const next=applyPaperExits(j,ticks);assert.equal(next.paper.positions[0].exitReason,reason);assert.equal(next.paper.positions[0].remaining,0);assert.equal(next.executions.length,1);
  assert.equal(applyPaperExits(next,ticks),next);
 }
});
test('multiple markets and partially reduced positions',()=>{
 const j={...emptyJournal(),paper:book(pos('a','long','SOL-PERP',.5),pos('b','short','BTC-PERP'),pos('c','long','ETH-PERP'))};
 const ticks=pendingPaperExits(j.paper,{'SOL-PERP':q(110),'BTC-PERP':q(90),'ETH-PERP':q(100)},now);
 const next=applyPaperExits(j,ticks);assert.equal(ticks.length,2);assert.equal(next.paper.positions[0].remaining,0);assert.equal(next.paper.positions[1].status,'closed');assert.equal(next.paper.positions[2].status,'open');assert.equal(next.paper.equity,j.paper.equity+15);
});
test('stale, invalid and pre-entry quotes do not trigger exits',()=>{
 const p=pos('a','long');const b=book(p);
 for(const quote of [q(94,now-31000),q(NaN),q(-1),q(94,now+6000)])assert.equal(pendingPaperExits(b,{'SOL-PERP':quote},now).length,0);
 assert.equal(pendingPaperExits(book({...p,openedAt:new Date(now-1000).toISOString()}),{'SOL-PERP':q(94,now-2000)},now).length,0);
});
test('optional protections and closed positions do not trigger',()=>{
 const p=pos('a','long');assert.equal(pendingPaperExits(book({...p,plan:{...p.plan,stop:0,target:0}},{...p,id:'b',status:'closed'}),{'SOL-PERP':q(94)},now).length,0);
});
test('committed trades also exit during recovery',()=>{
 const p=pos('committed','long'); const plan={...p.plan,id:'committed-plan'};
 const j={...emptyJournal(),plans:[plan],paper:book({...p,plan,direct:undefined})};
 const next=applyPaperExits({...j,recovery:{active:true,startedAt:openedAt,notes:''}},pendingPaperExits(j.paper,{'SOL-PERP':q(95)},now));
 assert.equal(next.paper.positions[0].status,'closed');assert.equal(next.paper.positions[0].exitReason,'stop');assert.equal(next.recovery?.active,true);
});
