import type {Rules} from './engine.ts';
import {validRules} from './workspace.ts';
const rank={observer:0,coach:1,strict:2};
export function isLoosening(old:Rules,next:Rules){return rank[next.mode]<rank[old.mode]||next.maxLeverage>old.maxLeverage||next.maxRiskPct>old.maxRiskPct||next.maxDailyLossPct>old.maxDailyLossPct||next.maxTrades>old.maxTrades||old.requirePlan&&!next.requirePlan;}
export function changeRules(old:Rules,next:Rules,lockedUntil:number,now:number){if(!validRules(next))throw Error('Invalid rule limits');if(!Number.isFinite(now)||!Number.isFinite(lockedUntil))throw Error('Invalid commitment time');if(now<lockedUntil&&isLoosening(old,next))throw Error('Your local commitment period is active. You can tighten rules or close positions.');return next;}
export const recoverySteps=['Review recent execution evidence','Identify a rule or process to improve','Revisit personal limits','Decide whether to continue or rest'];
export function csvCell(v:unknown){let s=String(v??'');if(/^[\s]*[=+\-@\t\r]/.test(s)&&typeof v!=='number')s="'"+s;return '"'+s.replaceAll('"','""')+'"';}
