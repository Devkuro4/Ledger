import {originalImport} from './behavioral-ledger.ts';
import {externalGuard,riskCheck} from './review-model.ts';
import {canonical} from './journal-sync.ts';
import {reports} from './workspace.ts';
import type {Workspace} from './workspace.ts';
import type {Execution,Plan} from './engine.ts';
// A scenario comparison, not a prediction of alternative fills. No fabricated candle data.
export function disciplineGap(p:Plan,e:Execution){
 if(e.source!=='simulation'||!['stop','target'].includes(e.exitEvidence||'')||!Number.isFinite(e.pnl)||!Number.isFinite(e.exit)||e.exit!<=0)return null;
 const plannedExit=e.exitEvidence==='stop'?p.stop:p.target;
 const planned=(plannedExit-p.entry)*p.size*(p.side==='long'?1:-1);
 return {planned,actual:e.pnl!,gap:planned-e.pnl!};
}
export function intelligence(w:Workspace){
 const rows=reports(w);const dimensions=['Entry','Size','Leverage','Exit'].map(name=>{const known=rows.flatMap(r=>r.result?.checks.filter(c=>c.name===name&&c.status!=='unknown')||[]);return {name,count:known.length,score:known.length?Math.round(100*known.filter(c=>c.status==='pass').length/known.length):null}});
 const sorted=rows.slice().sort((a,b)=>Date.parse(a.execution.closedAt||a.execution.openedAt)-Date.parse(b.execution.closedAt||b.execution.openedAt));let streak=0,best=0;
 for(const r of sorted){const p=r.match.status==='matched'?w.plans.find(p=>p.id===r.match.candidates[0]):undefined;const violation=(w.guardState?.decisions.some(d=>d.id===r.execution.id&&d.outcome!=='blocked'&&d.warnings.length>0)??false)||(externalGuard(w,r.execution,p)?.violations.length??0)>0;if(violation||riskCheck(r.execution,p).status==='fail'){streak=0;continue;}if(r.result?.verdict==='adherent')streak++;else if(r.result?.verdict==='deviation'||r.match.status!=='matched')streak=0;else continue;best=Math.max(best,streak);}
 const gaps=rows.flatMap(r=>{const p=w.plans.find(p=>p.id===r.match.candidates[0]);const g=r.match.status==='matched'&&p?disciplineGap(p,r.execution):null;return g?[g]:[]});
 const focus=dimensions.filter(d=>d.count>=3&&d.score!==null&&d.score<100).sort((a,b)=>a.score!-b.score!)[0]?.name||null;
 return {dimensions,streak,best,focus,gapCount:gaps.length,gap:gaps.reduce((s,g)=>s+g.gap,0),eligible:rows.filter(r=>r.result?.coverage===1).length,unmatched:rows.filter(r=>r.match.status!=='matched').length};
}
export function coachingPayload(w:Workspace){const a=intelligence(w);return {dimensions:a.dimensions,focus:a.focus,eligible:a.eligible,streak:a.streak,unmatched:a.unmatched,scope:'Local paper and user-reported records; not verified live trades'};}
// External imports are explicitly user-reported; never accept a claimed verification status.
export function importExternal(w:Workspace,raw:unknown):Workspace{
 if(!Array.isArray(raw)||raw.length>500)throw Error('Provide a JSON array of at most 500 closed executions');
 const out=[...w.executions];for(const x of raw){if(!x||typeof x!=='object')throw Error('Invalid execution');const r=x as Record<string,unknown>;
 const str=(k:string)=>{const v=r[k];if(typeof v!=='string'||!v.trim()||v.length>150)throw Error(`Invalid ${k}`);return v.trim()};const num=(k:string,positive=true)=>{const v=r[k];if(typeof v!=='number'||!Number.isFinite(v)||(positive&&v<=0))throw Error(`Invalid ${k}`);return v};
 const source=str('source');if(source!=='metatrader'&&source!=='solana')throw Error('Unsupported external source');const side=str('side');if(side!=='long'&&side!=='short')throw Error('Invalid side');const openedAt=str('openedAt'),closedAt=str('closedAt');if(!/(?:Z|[+-]\d{2}:\d{2})$/i.test(openedAt)||!/(?:Z|[+-]\d{2}:\d{2})$/i.test(closedAt)||!Number.isFinite(Date.parse(openedAt))||!Number.isFinite(Date.parse(closedAt))||Date.parse(closedAt)<Date.parse(openedAt))throw Error('Invalid execution timestamps');
 const accountId=str('accountId'),externalId=str('id');if(accountId.includes(':')||externalId.includes(':'))throw Error('Account and record identifiers cannot contain colons');const id=`external:${source}:${accountId}:${externalId}`;const e:Execution={id,source,accountId,market:str('market').toUpperCase(),side,openedAt,closedAt,entry:num('entry'),exit:num('exit'),size:num('size'),pnl:num('pnl',false),exitEvidence:'unknown',...(r.leverage===undefined?{}:{leverage:num('leverage')})};if(r.reference!==undefined)e.reference=str('reference');if(r.fees!==undefined)e.fees=num('fees',false);if(r.funding!==undefined)e.funding=num('funding',false);if(r.currency!==undefined)e.currency=str('currency').toUpperCase();for(const k of ['reportedStop','equityAtEntry','reportedMultiplier'] as const)if(r[k]!==undefined)e[k]=num(k);const prior=out.find(x=>x.id===id);if(prior){const {matchHistory,matchOverride,planId,...original}=originalImport(prior,w.behavioral);if(canonical(original)!==canonical(e))throw Error('Conflicting duplicate execution');continue}out.push(e);if(out.length>500)throw Error('Journal limit of 500 executions reached');
 }return {...w,executions:out};
}
export function weeklyReview(w:Workspace,now=Date.now()){
 const week=7*86400000;const rows=reports(w);const period=(start:number,end:number)=>{const eligible=rows.filter(r=>{const t=Date.parse(r.execution.closedAt||r.execution.openedAt);return t>=start&&t<end&&r.result?.coverage===1});return {count:eligible.length,score:eligible.length?Math.round(eligible.reduce((s,r)=>s+(r.result?.score??0),0)/eligible.length):null}};return {recent:period(now-week,now),previous:period(now-2*week,now-week)};
}
