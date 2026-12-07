import {decodeRecovery,decodeCoaching,decodeReviewSettings} from './review-model.ts';
import type {Recovery,Coaching,ReviewSettings} from './review-model.ts';
import {decodeGuard} from './guard-model.ts';
import type {GuardState} from './guard-model.ts';
import {freshPaper,validateDirectSnapshot} from './paper.ts';
import type {Paper} from './paper.ts';
import {validatePlan} from './engine.ts';
import type {Plan,Execution} from './engine.ts';
export type JournalData={plans:Plan[];executions:Execution[];paper?:Paper;guardState?:GuardState;recovery?:Recovery;coaching?:Coaching;reviewSettings?:ReviewSettings};
export function decodePaper(value:unknown):Paper{
 const b=value as Paper;
 const finite=(x:unknown)=>typeof x==='number'&&Number.isFinite(x);
 const positive=(x:unknown)=>finite(x)&&Number(x)>0;
 const date=(x:unknown)=>typeof x==='string'&&Number.isFinite(Date.parse(x));
 if(!b||!finite(b.equity)||!Array.isArray(b.positions)||!Array.isArray(b.events)||b.positions.length>500||b.events.length>5000)throw Error('Invalid paper account');
 if(b.funding!==undefined&&(!Array.isArray(b.funding)||b.funding.length>1000||new Set(b.funding.map(e=>e?.id)).size!==b.funding.length||b.funding.some(e=>!e||typeof e.id!=='string'||!e.id||!date(e.at)||!finite(e.delta)||e.delta===0)))throw Error('Invalid virtual funding history');
 const ids=new Set<string>(); const plans=new Set<string>();
 for(const p of b.positions){if(!p||(p.direct!==undefined&&p.direct!==true)||typeof p.id!=='string'||!p.id||ids.has(p.id)||!p.plan||typeof p.plan.rationale!=='string'||(p.direct?!validateDirectSnapshot(p):validatePlan(p.plan).length>0)||p.plan.accountId!=='preview'||plans.has(p.plan.id)||!date(p.openedAt)||!positive(p.entry)||![p.remaining,p.closedSize,p.exitValue,p.pnl].every(finite)||p.remaining<0||p.closedSize<0||p.exitValue<0||Math.abs(p.remaining+p.closedSize-p.plan.size)>1e-8*Math.max(1,p.plan.size)||!['open','closed'].includes(p.status)||(p.status==='open'?p.remaining<=0:p.remaining!==0||!date(p.closedAt)||!['stop','target','manual'].includes(p.exitReason||'')))throw Error('Invalid paper position');ids.add(p.id);plans.add(p.plan.id);}
 for(const e of b.events){if(!e||!ids.has(e.position)||!date(e.at)||!['open','close'].includes(e.kind)||!positive(e.price)||!positive(e.size))throw Error('Invalid paper event');}
 return b;
}
export const sessionKey=(userId:string)=>`ledger-paper-session-v1:${userId}`;
export function readSession(storage:Pick<Storage,'getItem'>,userId:string):JournalData&{paper:Paper}|null{const raw=storage.getItem(sessionKey(userId));if(!raw)return null;const x=JSON.parse(raw);if(x.userId!==userId||!Array.isArray(x.plans)||!Array.isArray(x.executions))throw Error('Invalid session backup');return {plans:x.plans,executions:x.executions,paper:decodePaper(x.paper),...(x.guardState?{guardState:decodeGuard(x.guardState)}:{}),...(x.recovery?{recovery:decodeRecovery(x.recovery)}:{}),...(x.coaching?{coaching:decodeCoaching(x.coaching)}:{}),...(x.reviewSettings?{reviewSettings:decodeReviewSettings(x.reviewSettings)}:{})};}
export function writeSession(storage:Pick<Storage,'setItem'>,userId:string,data:JournalData&{paper:Paper}){storage.setItem(sessionKey(userId),JSON.stringify({userId,...data}));}
export function restorePaper(saved:Paper|undefined,current:Paper):Paper{if(saved)return decodePaper(saved);if(current.positions.length||current.events.length)throw Error('Older cloud backup has no paper account. Export your current records before clearing or restoring it.');return freshPaper();}
