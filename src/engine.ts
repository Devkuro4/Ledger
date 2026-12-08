import type {MatchEdit} from './review-model.ts';
import {activeAt,bounds,commitmentIssues,plannedMetrics} from './commit-model.ts';
import type {Commitment} from './commit-model.ts';
export type Side = 'long' | 'short';
export type Mode = 'observer' | 'coach' | 'strict';
export type Plan = {id:string; accountId:string; market:string; side:Side; entry:number; stop:number; target:number; size:number; leverage:number; rationale:string; committedAt:string}&Commitment;
export type Execution = {id:string;matchOverride?:string|null;matchHistory?:MatchEdit[];reference?:string;fees?:number;funding?:number;currency?:string;reportedStop?:number;equityAtEntry?:number;reportedMultiplier?:number;planId?:string; accountId:string; market:string; side:Side; openedAt:string; closedAt?:string; entry:number; size:number; leverage?:number; exit?:number; pnl?:number; exitEvidence?:'stop'|'target'|'manual'|'unknown'; source:'solana'|'metatrader'|'simulation'|'snapshot'};
export type Rules = {mode:Mode; maxLeverage:number; maxRiskPct:number; maxDailyLossPct:number; maxTrades:number; requirePlan:boolean};
const positive=(x:number)=>Number.isFinite(x)&&x>0;
export function validatePlan(p:Plan):string[]{
 const issues:string[]=[];
 if(!p.id||!p.accountId||!p.market||!p.rationale.trim()||!Number.isFinite(Date.parse(p.committedAt)))issues.push('Missing commitment details');
 if(![p.entry,p.stop,p.target,p.size,p.leverage].every(positive))issues.push('Invalid numeric parameters');
 if(p.side!=='long'&&p.side!=='short')issues.push('Invalid side');
 if(!(p.side==='long'?p.stop<p.entry&&p.target>p.entry:p.stop>p.entry&&p.target<p.entry))issues.push('Invalid stop or target direction');
 return [...issues,...commitmentIssues(p)];
}
export function planMetrics(p:Plan){if(validatePlan(p).length)throw Error('Invalid plan');const m=plannedMetrics(p);return {grossRisk:m.risk??NaN,grossReward:m.reward??NaN,rewardRisk:m.ratio??NaN};}
export function guard(r:Rules, context:{action:'increase'|'reduce';native:boolean;plan?:Plan;equity?:number;dailyLoss?:number;tradeCount?:number;acknowledged?:boolean}){
 if(context.action==='reduce')return {allowed:true,violations:[],unknown:[]};
 const violations:string[]=[],unknown:string[]=[]; const p=context.plan;
 if(!p&&r.requirePlan)violations.push('Plan required');
 if(p){const errors=validatePlan(p);violations.push(...errors);if(p.leverage>r.maxLeverage)violations.push('Leverage limit');if(!errors.length&&positive(context.equity??0)){if(!Number.isFinite(planMetrics(p).grossRisk))unknown.push('Risk');else if(planMetrics(p).grossRisk/context.equity!*100>r.maxRiskPct)violations.push('Risk limit');}else unknown.push('Risk');}else unknown.push('Risk','Leverage');
 if(positive(context.equity??0)&&Number.isFinite(context.dailyLoss)&&context.dailyLoss!>=0){if(context.dailyLoss!/context.equity!*100>=r.maxDailyLossPct)violations.push('Daily loss limit');}else unknown.push('Daily loss');
 if(Number.isInteger(context.tradeCount)&&context.tradeCount!>=0){if(context.tradeCount!>=r.maxTrades)violations.push('Trade count limit');}else unknown.push('Trade count');
 const needsReview=violations.length+unknown.length>0;
 return {allowed:!context.native||!needsReview||r.mode==='observer'||(r.mode==='coach'&&!!context.acknowledged),violations,unknown};
}
export function matchPlans(e:Execution,plans:Plan[]){const candidates=plans.filter(p=>e.matchOverride!==null&&(!(e.matchOverride??e.planId)||p.id===(e.matchOverride??e.planId))&&!validatePlan(p).length&&activeAt(p,plans,Date.parse(e.openedAt))&&(!p.platform||p.platform===e.source)&&p.accountId===e.accountId&&p.market===e.market&&p.side===e.side&&Date.parse(p.committedAt)<Date.parse(e.openedAt));return {status:candidates.length===1?'matched':candidates.length?'ambiguous':'unmatched',candidates:candidates.map(p=>p.id)};}
export function evaluate(p:Plan,e:Execution,tolerance=0.005){if(validatePlan(p).length||!Number.isFinite(tolerance)||tolerance<0||matchPlans(e,[p]).status!=='matched')throw Error('Invalid plan or execution association');
 const checks:{name:string;status:'pass'|'fail'|'unknown'}[]=[];
 const add=(name:string,valid:boolean,pass:boolean)=>checks.push({name,status:!valid?'unknown':pass?'pass':'fail'});
 add('Entry',positive(e.entry),e.entry>=bounds(p)[0]*(1-tolerance)&&e.entry<=bounds(p)[1]*(1+tolerance));
 add('Size',positive(e.size),Math.abs(e.size-p.size)/p.size<=tolerance);
 add('Leverage',positive(e.leverage??0),e.leverage!<=p.leverage);
 // A price difference alone cannot establish whether a protective order was ignored.
 const expected=e.exitEvidence==='stop'?p.stop:e.exitEvidence==='target'?p.target:undefined;
 add('Exit',positive(e.exit??0)&&expected!==undefined,expected!==undefined&&Math.abs(e.exit!-expected)/expected<=tolerance);
 const known=checks.filter(c=>c.status!=='unknown');const score=known.length?100*known.filter(c=>c.status==='pass').length/known.length:null;
 return {checks,score,coverage:known.length/checks.length,verdict:checks.some(c=>c.status==='fail')?'deviation':known.length===checks.length?'adherent':'insufficient_evidence',pnl:e.pnl};
}
