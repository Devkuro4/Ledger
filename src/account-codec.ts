import {decodeRecovery,decodeCoaching,validateMatchMetadata,decodeReviewSettings} from './review-model.ts';
import {decodeGuard} from './guard-model.ts';
import type {Journal} from './account-transactions.ts';
import {freshPaper} from './paper.ts';
import type {Paper} from './paper.ts';
import {decodePaper} from './paper-persistence.ts';
import {validatePlan} from './engine.ts';
import type {Plan,Execution} from './engine.ts';
import {decodeBehavior} from './behavioral-ledger.ts';
export function decodeJournal(value:unknown):Journal{
 const d=value as {version:number;plans:Plan[];executions:Execution[];paper?:Paper;appliedOps?:string[];guardState?:unknown;recovery?:unknown;coaching?:unknown;reviewSettings?:unknown;behavioral?:unknown};
 if(!d||d.version!==1||!Array.isArray(d.plans)||!Array.isArray(d.executions)||d.plans.length>500||d.executions.length>500)throw Error('Invalid journal backup');
 const str=(x:unknown)=>typeof x==='string'&&x.length>0&&x.length<=2000;
 for(const p of d.plans){if(!p||![p.id,p.accountId,p.market,p.rationale,p.committedAt].every(str)||validatePlan(p).length)throw Error('Invalid saved plan');}
 for(const e of d.executions){if(!e||![e.id,e.accountId,e.market,e.openedAt].every(str)||!['long','short'].includes(e.side)||!['simulation','solana','metatrader','snapshot'].includes(e.source)||!Number.isFinite(Date.parse(e.openedAt))||![e.entry,e.size].every(n=>Number.isFinite(n)&&n>0)||[e.leverage,e.exit,e.pnl].some(n=>n!==undefined&&!Number.isFinite(n)))throw Error('Invalid saved execution');validateMatchMetadata(e);if([e.reportedStop,e.equityAtEntry,e.reportedMultiplier].some(n=>n!==undefined&&(!Number.isFinite(n)||n<=0))||[e.fees,e.funding].some(n=>n!==undefined&&!Number.isFinite(n))||[e.reference,e.currency].some(v=>v!==undefined&&!str(v)))throw Error('Invalid execution evidence');}
 if(new Set(d.plans.map(p=>p.id)).size!==d.plans.length||new Set(d.executions.map(e=>e.id)).size!==d.executions.length)throw Error('Duplicate journal records');
 if(d.appliedOps!==undefined&&(!Array.isArray(d.appliedOps)||d.appliedOps.length>128||d.appliedOps.some(x=>typeof x!=='string'||x.length>100)))throw Error('Invalid operation history');
 return {version:1,...(d.behavioral!==undefined?{behavioral:decodeBehavior(d.behavioral)}:{}),plans:d.plans,executions:d.executions,paper:d.paper===undefined?freshPaper():decodePaper(d.paper),...(d.guardState!==undefined?{guardState:decodeGuard(d.guardState)}:{}),...(d.recovery!==undefined?{recovery:decodeRecovery(d.recovery)}:{}),...(d.coaching!==undefined?{coaching:decodeCoaching(d.coaching)}:{}),...(d.reviewSettings!==undefined?{reviewSettings:decodeReviewSettings(d.reviewSettings)}:{}),...(d.appliedOps?{appliedOps:d.appliedOps}:{})};
}
