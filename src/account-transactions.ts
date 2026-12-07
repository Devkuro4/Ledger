import {emptyRecovery,recoveryActive,defaultReviewSettings} from './review-model.ts';
import type {Recovery,Coaching,ReviewSettings} from './review-model.ts';
import {freshGuard} from './guard-model.ts';
import type {GuardState} from './guard-model.ts';
import {fillAssessment,directPlan,directAssessment,openDirect,changePaperBalance} from './paper.ts';
import {activeAt,planState} from './commit-model.ts';
import {canonical} from './journal-sync.ts';
import {transientCloudError} from './cloud-policy.ts';
import {freshPaper,openPaper,closePaper,tick,closedExecutions} from './paper.ts';
import type {Paper} from './paper.ts';
import type {Plan,Execution,Rules} from './engine.ts';
import {validatePlan,matchPlans} from './engine.ts';
import type {BehavioralLedger} from './behavioral-ledger.ts';
export type Journal={version:1;plans:Plan[];executions:Execution[];paper:Paper;guardState?:GuardState;recovery?:Recovery;coaching?:Coaching;reviewSettings?:ReviewSettings;appliedOps?:string[];behavioral?:BehavioralLedger};
export type AccountRow={revision:string;payload:Journal};
export type Mutation=(journal:Journal)=>Journal;
export type Store={read:()=>Promise<AccountRow|null>;write:(journal:Journal,expected:string|null)=>Promise<AccountRow|null>};
export const emptyJournal=():Journal=>({version:1,plans:[],executions:[],paper:freshPaper()});
export const snapshot=(j:Journal)=>canonical({version:1,behavioral:j.behavioral??null,plans:j.plans,executions:j.executions,paper:j.paper,guardState:j.guardState??freshGuard(),recovery:j.recovery??emptyRecovery(),coaching:j.coaching??null,reviewSettings:j.reviewSettings??defaultReviewSettings()});
export const availablePlans=(plans:Plan[],book:Paper,now=Date.now(),executions:Execution[]=[])=>{const linked=linkedExecutions({plans,executions});return plans.filter(p=>activeAt(p,plans,now)&&p.accountId==='preview'&&(!p.platform||p.platform==='simulation')&&!book.positions.some(x=>x.plan.id===p.id)&&!linked.some(e=>e.planId===p.id));};
export function linkedExecutions(j:Pick<Journal,'plans'|'executions'>){return j.executions.map(e=>{const m=matchPlans(e,j.plans);return {...e,planId:m.status==='matched'?m.candidates[0]:undefined}});}
export function appendPlan(j:Journal,p:Plan):Journal{const errors=validatePlan(p);if(errors.length)throw Error(errors.join('; '));const old=j.plans.find(x=>x.id===p.id);if(old){if(canonical(old)===canonical(p))return j;throw Error('Plan ID already exists');}if(p.supersedes){const prior=j.plans.find(x=>x.id===p.supersedes);if(!prior||!['committed','draft','expired'].includes(planState(prior,j.plans,linkedExecutions(j),j.paper.positions))||Date.parse(p.committedAt)<=Date.parse(prior.committedAt)||j.plans.some(x=>x.supersedes===prior.id&&!x.draft))throw Error('Previous plan can no longer be revised. Reuse it as a new setup.');if(p.draft)throw Error('Save a revision as a committed plan.');}return {...j,plans:[...j.plans,p]};}
export function cancelPlan(j:Journal,id:string,at:string):Journal{const p=j.plans.find(x=>x.id===id);if(!p||!['draft','committed','expired'].includes(planState(p,j.plans,linkedExecutions(j),j.paper.positions)))throw Error('Only unused plans can be cancelled');if(!Number.isFinite(Date.parse(at))||Date.parse(at)<Date.parse(p.committedAt))throw Error('Invalid cancellation time');return {...j,plans:j.plans.map(x=>x.id===id?{...x,cancelledAt:at}:x)};}
export type TradeAction={type:'open';planId:string;id:string;price:number;at:string;rules:Rules;ack:boolean;recovery:boolean;guardVersion?:number;reviewedWarnings?:string[]}|{type:'direct';id:string;market:string;side:Plan['side'];price:number;size:number;leverage:number;stop:number;target:number;at:string;ack:boolean;guardVersion:number;reviewedWarnings:string[]}|{type:'fund';id:string;amount:number;at:string}|{type:'reduce';id:string;price:number;quantity:number|'all';at:string}|{type:'tick';market:string;positionId?:string;price:number;at:string};
export function tradeMutation(j:Journal,a:TradeAction):Journal{
 let paper=j.paper;let guardState=j.guardState;
 if(a.type==='open'){
  if(recoveryActive(j.recovery))throw Error('Eclipse is active. Resume voluntarily before opening new simulated exposure.');
  const p=j.plans.find(x=>x.id===a.planId);if(!p)throw Error('This plan is no longer available. Select or commit a plan.');
  if(paper.positions.some(x=>x.id===a.id&&x.plan.id===p.id))return j;
  if(!activeAt(p,j.plans,Date.parse(a.at))||!availablePlans(j.plans,paper,Date.now(),j.executions).some(x=>x.id===p.id))throw Error('This plan has already been executed or is no longer active. Select an unused committed plan or recommit it.');
  const state=j.guardState??freshGuard();const rules=j.guardState||a.guardVersion!==undefined?state.rules:a.rules;
  if(state.decisions.some(d=>d.id===a.id))return j;
  const check=fillAssessment(paper,rules,p,a.price,a.at,false),warnings=[...check.violations,...check.unknown];
  const ack=a.ack&&((!j.guardState&&a.guardVersion===undefined)||(a.guardVersion===state.version&&JSON.stringify(a.reviewedWarnings)===JSON.stringify(warnings)));
  const blocked=check.hard||rules.mode==='strict'&&warnings.length>0||rules.mode==='coach'&&warnings.length>0&&!ack;
  if((j.guardState||a.guardVersion!==undefined)&&a.guardVersion!==state.version)throw Error('Guard rules changed. Review the latest rules before opening.');
  if(j.guardState||a.guardVersion!==undefined)guardState={...state,decisions:[...state.decisions,{id:a.id,at:a.at,version:state.version,planId:p.id,outcome:blocked?'blocked' as const:warnings.length&&ack&&rules.mode==='coach'?'acknowledged' as const:'allowed' as const,warnings}].slice(-500)};
  if(blocked){if(!j.guardState&&a.guardVersion===undefined)throw Error(warnings.join('; '));return {...j,guardState};}
  paper=openPaper(paper,rules,p,a.price,a.id,a.at,ack,a.recovery);
 }else if(a.type==='direct'){
  if(recoveryActive(j.recovery))throw Error('Eclipse is active. Resume voluntarily before opening new simulated exposure.');
  const state=j.guardState??freshGuard();if(state.decisions.some(d=>d.id===a.id)||paper.positions.some(p=>p.id===a.id))return j;
  if(a.guardVersion!==state.version)throw Error('Guard rules changed. Review the latest rules before opening.');
  const p=directPlan(a),check=directAssessment(paper,state.rules,p,a.at),warnings=[...check.violations,...check.unknown];
  const ack=a.ack&&JSON.stringify(a.reviewedWarnings)===JSON.stringify(warnings);
  const blocked=check.hard||state.rules.mode==='strict'&&warnings.length>0||state.rules.mode==='coach'&&warnings.length>0&&!ack;
  guardState={...state,decisions:[...state.decisions,{id:a.id,at:a.at,version:state.version,planId:p.id,outcome:blocked?'blocked' as const:warnings.length&&ack&&state.rules.mode==='coach'?'acknowledged' as const:'allowed' as const,warnings}].slice(-500)};
  if(blocked)return {...j,guardState};
  paper=openDirect(paper,state.rules,p,a.id,a.at,ack);
 }else if(a.type==='fund'){
  paper=changePaperBalance(paper,a.id,a.amount,a.at);
 }else if(a.type==='reduce'){
  const p=paper.positions.find(x=>x.id===a.id);if(!p)throw Error('Position no longer exists on this account.');
  if(p.status==='closed')return j;
  // Full close always uses latest remaining quantity. Explicit partial reductions are validated against the latest state.
  paper=closePaper(paper,p.id,a.price,a.quantity==='all'?p.remaining:a.quantity,a.at);
 }else paper=tick(paper,a.market,a.price,a.at,a.positionId);
 if(paper===j.paper)return j;
 const executions=closedExecutions(paper);return {...j,paper,...(guardState?{guardState}:{}),executions:[...j.executions.filter(e=>!executions.some(n=>n.id===e.id)),...executions]};
}
// Pure optimistic transaction runner. The database revision trigger is the compare-and-swap authority.
// A collision replays the user's intent against the latest row, never writes an old snapshot.
// Stable operation IDs make retries safe even if a write committed but its response was lost.
export async function transact(store:Store,id:string,mutate:Mutation,delay:(ms:number)=>Promise<void>=ms=>new Promise(r=>setTimeout(r,ms))):Promise<AccountRow>{
 let sawRow=false;let last:unknown;
 for(let attempt=0;attempt<6;attempt++){
  try{
   const row=await store.read();
   if(sawRow&&!row)throw Error('Cloud journal was deleted during this action. No trade was submitted.');
   sawRow ||= !!row;
   const before=row?.payload??emptyJournal();
   if(row&&before.appliedOps?.includes(id))return row;
   const next=mutate(before);
   if(row&&snapshot(next)===snapshot(before))return row;
   const candidate={...next,appliedOps:[...(before.appliedOps??[]).filter(x=>x!==id),id].slice(-128)};
   const saved=await store.write(candidate,row?.revision??null);
   if(saved)return saved;
   last=Error('Concurrent update');
  }catch(e){if(!transientCloudError(e))throw e;last=e;}
  await delay(80*(attempt+1));
 }
 // Last read can confirm a write whose response was interrupted.
 const final=await store.read().catch(()=>null);
 if(final?.payload.appliedOps?.includes(id))return final;
 throw Error('Cloud confirmation unavailable. Refresh account status before retrying. '+(last instanceof Error?last.message:''));
}
