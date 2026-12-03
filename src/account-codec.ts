import type {Journal} from './account-transactions.ts';
import {freshPaper} from './paper.ts';
import type {Paper} from './paper.ts';
import {decodePaper} from './paper-persistence.ts';
import {validatePlan} from './engine.ts';
import type {Plan,Execution} from './engine.ts';
export function decodeJournal(value:unknown):Journal{
 const d=value as {version:number;plans:Plan[];executions:Execution[];paper?:Paper;appliedOps?:string[]};
 if(!d||d.version!==1||!Array.isArray(d.plans)||!Array.isArray(d.executions)||d.plans.length>500||d.executions.length>500)throw Error('Invalid journal backup');
 const str=(x:unknown)=>typeof x==='string'&&x.length>0&&x.length<=2000;
 for(const p of d.plans){if(!p||![p.id,p.accountId,p.market,p.rationale,p.committedAt].every(str)||validatePlan(p).length)throw Error('Invalid saved plan');}
 for(const e of d.executions){if(!e||![e.id,e.accountId,e.market,e.openedAt].every(str)||!['long','short'].includes(e.side)||!['simulation','solana','metatrader'].includes(e.source)||!Number.isFinite(Date.parse(e.openedAt))||![e.entry,e.size].every(n=>Number.isFinite(n)&&n>0)||[e.leverage,e.exit,e.pnl].some(n=>n!==undefined&&!Number.isFinite(n)))throw Error('Invalid saved execution');}
 if(new Set(d.plans.map(p=>p.id)).size!==d.plans.length||new Set(d.executions.map(e=>e.id)).size!==d.executions.length)throw Error('Duplicate journal records');
 if(d.appliedOps!==undefined&&(!Array.isArray(d.appliedOps)||d.appliedOps.length>128||d.appliedOps.some(x=>typeof x!=='string'||x.length>100)))throw Error('Invalid operation history');
 return {version:1,plans:d.plans,executions:d.executions,paper:d.paper===undefined?freshPaper():decodePaper(d.paper),...(d.appliedOps?{appliedOps:d.appliedOps}:{})};
}
