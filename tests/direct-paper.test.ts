import {test} from 'node:test';
import assert from 'node:assert/strict';
import {emptyJournal,tradeMutation,appendPlan} from '../src/account-transactions.ts';
import {freshGuard} from '../src/guard-model.ts';
import {directPlan,directAssessment,tick} from '../src/paper.ts';
import {matchPlans,type Plan} from '../src/engine.ts';
import {decodeJournal} from '../src/account-codec.ts';
import {timeline} from '../src/behavioral-ledger.ts';
import {balanceHistory} from '../src/components/overview-history.ts';
import {applyLiveCandle} from '../src/live-candles.ts';
const at='2026-12-07T06:00:00.000Z',later='2026-12-07T06:01:00.000Z';
const g=freshGuard();
const base=()=>({...emptyJournal(),guardState:g});
const order={type:'direct' as const,id:'direct-1',market:'SOL-PERP',side:'long' as const,price:150,size:1,leverage:2,stop:147,target:159,at,ack:false,guardVersion:g.version,reviewedWarnings:[]};
test('direct long opens without a commitment, closes and never silently associates with an existing plan',()=>{
 const p:Plan={id:'plan-1',accountId:'preview',market:'SOL-PERP',side:'long',entry:150,stop:147,target:159,size:1,leverage:2,rationale:'A prior plan',committedAt:'2026-12-07T05:59:00Z'};
 const initial=appendPlan(base(),p);const opened=tradeMutation(initial,order);assert.equal(opened.paper.positions[0].direct,true);assert.equal(opened.plans.length,1);assert.equal(opened.paper.positions[0].entry,150);
 const closed=tradeMutation(opened,{type:'reduce',id:order.id,price:155,quantity:'all',at:later});assert.equal(closed.paper.equity,1005);assert.equal(closed.executions[0].matchOverride,null);assert.equal(matchPlans(closed.executions[0],closed.plans).status,'unmatched');assert.deepEqual(decodeJournal(JSON.parse(JSON.stringify(closed))),closed);
});
test('direct short reduces and closes correctly',()=>{
 const short={...order,side:'short' as const,stop:153,target:141,size:2};const opened=tradeMutation(base(),short);const reduced=tradeMutation(opened,{type:'reduce',id:order.id,price:148,quantity:1,at:later});const closed=tradeMutation(reduced,{type:'reduce',id:order.id,price:145,quantity:'all',at:later});assert.equal(closed.paper.equity,1007);assert.equal(closed.executions[0].pnl,7);assert.equal(closed.executions[0].matchOverride,null);
});
test('strict required commitment and coach acknowledgement are respected',()=>{
 const locked={...base(),guardState:{...g,rules:{...g.rules,mode:'strict' as const,requirePlan:true}}};const denied=tradeMutation(locked,order);assert.equal(denied.paper.positions.length,0);assert.equal(denied.guardState?.decisions.at(-1)?.outcome,'blocked');
 const coach={...base(),guardState:{...g,rules:{...g.rules,requirePlan:true}}};const allowed=tradeMutation(coach,{...order,ack:true,reviewedWarnings:['Plan required']});assert.equal(allowed.paper.positions.length,1);assert.equal(allowed.guardState?.decisions.at(-1)?.outcome,'acknowledged');
 const stale=tradeMutation(coach,{...order,ack:true,reviewedWarnings:['Different warning']});assert.equal(stale.paper.positions.length,0);
});
test('no protection is allowed only under applicable Guard policy; missing levels never trigger an automatic close',()=>{
 const o={...order,stop:0,target:0};const p=directPlan(o);assert.deepEqual(directAssessment(base().paper,g.rules,p,at).unknown,['Risk (no stop set)']);const j=tradeMutation(base(),{...o,ack:true,reviewedWarnings:['Risk (no stop set)']});assert.equal(j.paper.positions.length,1);assert.equal(tick(j.paper,o.market,200,later).positions[0].status,'open');assert.deepEqual(decodeJournal(JSON.parse(JSON.stringify(j))),j);
 const strict={...base(),guardState:{...g,rules:{...g.rules,mode:'strict' as const}}};assert.equal(tradeMutation(strict,o).paper.positions.length,0);
});
test('Eclipse and margin block new orders; direct order retries are idempotent',()=>{
 assert.throws(()=>tradeMutation({...base(),recovery:{active:true,notes:'',completed:[]}},order),/Eclipse/);
 assert.throws(()=>tradeMutation(base(),{...order,size:100,ack:true,reviewedWarnings:['Risk limit']}),/collateral/);
 const opened=tradeMutation(base(),order);assert.equal(tradeMutation(opened,order),opened);
});
test('virtual balance adjustments preserve records and appear in Journal separately from executions',()=>{
 const closed=tradeMutation(tradeMutation(base(),order),{type:'reduce',id:order.id,price:155,quantity:'all',at:later});const fund={type:'fund' as const,id:'fund-1',amount:5000,at:'2026-12-07T06:02:00Z'};const updated=tradeMutation(closed,fund);assert.equal(updated.paper.equity,5000);assert.equal(updated.paper.funding?.[0].delta,3995);assert.equal(updated.executions[0].pnl,5);assert.equal(updated.plans.length,0);assert.ok(timeline(updated).some(x=>x.title==='Virtual balance adjustment'));assert.deepEqual(balanceHistory(updated.paper).map(p=>p.value),[1000,1005,5000]);assert.deepEqual(decodeJournal(JSON.parse(JSON.stringify(updated))),updated);assert.equal(tradeMutation(updated,fund),updated);
 assert.throws(()=>tradeMutation(tradeMutation(base(),order),fund),/Close open positions/);
});
test('live candle updates OHLC within the current interval and appends observed next candle without invented volume',()=>{
 const rows=[{time:60,open:100,high:102,low:99,close:101,volume:7}];const a=applyLiveCandle(rows,{price:105,time:90000},'1m');assert.deepEqual(a[0],{time:60,open:100,high:105,low:99,close:105,volume:7});const b=applyLiveCandle(a,{price:98,time:100000},'1m');assert.equal(b[0].low,98);const c=applyLiveCandle(b,{price:110,time:240000},'1m');assert.equal(c.length,2);assert.deepEqual(c[1],{time:240,open:110,high:110,low:110,close:110,volume:0});assert.equal(applyLiveCandle(c,{price:42,time:100000},'1m'),c);
});

test('direct target and stop triggers close at the observed quote, not the requested level',()=>{const j=tradeMutation(base(),order);const closed=tradeMutation(j,{type:'tick',market:order.market,positionId:order.id,price:160,at:later});assert.equal(closed.paper.positions[0].exitReason,'target');assert.equal(closed.executions[0].exit,160);assert.equal(closed.executions[0].pnl,10);const stopped=tradeMutation(j,{type:'tick',market:order.market,positionId:order.id,price:146,at:later});assert.equal(stopped.paper.positions[0].exitReason,'stop');assert.equal(stopped.executions[0].exit,146);});
test('when historical candles are absent, a real observed tick can start a candle without fabricating history',()=>{assert.deepEqual(applyLiveCandle([],{price:150,time:61000},'1m'),[{time:60,open:150,high:150,low:150,close:150,volume:0}]);});
