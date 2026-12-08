import { externalGuard, riskCheck } from './review-model.ts';
import type {Recovery,Coaching,ReviewSettings} from './review-model.ts';
import type {GuardState} from './guard-model.ts';
import {evaluate,matchPlans,validatePlan,guard} from './engine.ts';
import type {Plan,Execution,Rules} from './engine.ts';
export type Profile={display_name:string;trading_mode:'native'|'connected'|'both';experience:'beginner'|'intermediate'|'advanced';goal:string;username?:string|null;bio?:string;avatar?:string|null;cover?:string|null;trading_style?:string;markets?:string};
import type {BehavioralLedger} from './behavioral-ledger.ts';
export type Workspace={profile:Profile|null;behavioral?:BehavioralLedger;plans:Plan[];executions:Execution[];rules:Rules;recovery:Recovery;coaching?:Coaching;reviewSettings?:ReviewSettings; lockedUntil?:number;guardState?:GuardState;};
export const initial=():Workspace=>({profile:null,plans:[],executions:[],rules:{mode:'coach',maxLeverage:5,maxRiskPct:2,maxDailyLossPct:5,maxTrades:3,requirePlan:true},recovery:{active:false,notes:'',completed:[]}});
export function addPlan(w:Workspace,p:Plan){const errors=validatePlan(p);if(errors.length)throw Error(errors.join('; '));if(w.plans.some(x=>x.id===p.id))throw Error('Duplicate plan');return {...w,plans:[...w.plans,p]};}
export function importSample(w:Workspace,p:Plan,variant:'adherent'|'deviation',id:string,openedAt:string){if(!w.plans.some(x=>x.id===p.id))throw Error('Unknown plan');if(w.executions.some(x=>x.id===id))return w;const e:Execution={id,accountId:p.accountId,market:p.market,side:p.side,openedAt,entry:p.entry,size:p.size,leverage:variant==='adherent'?p.leverage:p.leverage*2,exit:variant==='adherent'?p.stop:p.target,exitEvidence:variant==='adherent'?'stop':'target',pnl:(variant==='adherent'?-1:1)*Math.abs((variant==='adherent'?p.stop:p.target)-p.entry)*p.size,source:'simulation'};return {...w,executions:[...w.executions,e]};}
export function reports(w:Workspace){return w.executions.map(e=>{const m=matchPlans(e,w.plans);return {execution:e,match:m,result:m.status==='matched'?evaluate(w.plans.find(p=>p.id===m.candidates[0])!,e,(w.reviewSettings?.tolerancePct??0.5)/100):null};});}
type ExecutionReport = ReturnType<typeof reports>[number];

export function recordedViolation(w: Workspace, row: ExecutionReport): boolean {
  const plan = row.match.status === 'matched'
    ? w.plans.find((candidate) => candidate.id === row.match.candidates[0])
    : undefined;
  const decision = w.guardState?.decisions.find((item) => item.id === row.execution.id && item.outcome !== 'blocked');
  return Boolean(decision?.warnings.length)
    || Boolean(externalGuard(w, row.execution, plan)?.violations.length)
    || riskCheck(row.execution, plan).status === 'fail';
}

export function summary(w: Workspace, rows = reports(w)) {
  let complete = 0;
  let unplanned = 0;
  let adherent = 0;
  let confirmedViolations = 0;
  let points = 0;
  let provisional = 0;
  let knownPoints = 0;
  for (const row of rows) {
    const violation = recordedViolation(w, row);
    if (row.match.status === 'unmatched') {
      if (row.execution.source==='simulation' || violation) unplanned++;
    } else if (row.result?.coverage === 1) {
      complete++;
      if (!violation) {
        points += row.result.score ?? 0;
        if (row.result.verdict === 'adherent') adherent++;
      }
    } else if (row.result?.score != null && !violation) {
      provisional++; knownPoints+=row.result.score;
    } else if (violation) {
      confirmedViolations++;
    }
  }
  const assessed = complete + unplanned + confirmedViolations;
  const unresolved = rows.length - assessed;
  const average = assessed + provisional ? (points + knownPoints) / (assessed + provisional) : null;
  const rounded = average === null ? null : Math.round(average);
  return {
    count: rows.length, adherent, assessed, unplanned, unresolved,
    score: rounded, provisional,
    coverage: rows.length ? assessed / rows.length : 0,
  };
}

export function check(w:Workspace,p:Plan,acknowledged=false){return guard(w.rules,{native:true,action:'increase',plan:p,equity:1000,dailyLoss:0,tradeCount:w.executions.length,acknowledged});}
export function validRules(r:Rules){return ['observer','coach','strict'].includes(r.mode)&&[r.maxLeverage,r.maxRiskPct,r.maxDailyLossPct,r.maxTrades].every(x=>Number.isFinite(x)&&x>0)&&r.maxRiskPct<=100&&r.maxDailyLossPct<=100&&Number.isInteger(r.maxTrades);}
