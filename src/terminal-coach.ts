import type {Plan,Rules} from './engine.ts';
import type {Paper} from './paper.ts';
export type TerminalCoachContext = {
  source:'paper'; market:string; openPositions:number; recoveryActive:boolean;
  guardMode:Rules['mode']; maxRiskPct:number; maxLeverage:number;
  guardStatus:'not-evaluated'|'allowed'|'blocked'; guardIssues?:{violations:number;unknown:number};
  plan?:{side:Plan['side'];entry:number;stop:number;target:number;size:number;leverage:number};
};
export function terminalCoachContext(market:string,book:Paper,rules:Rules,recoveryActive:boolean,plan:Plan|undefined,guard:{allowed:boolean;violations?:string[];unknown?:string[]}|null,entryPrice:string):TerminalCoachContext {
  const matching=plan?.market===market?plan:undefined;
  const entry=Number(entryPrice)>0?Number(entryPrice):matching?.entry;
  return {source:'paper',market,openPositions:book.positions.filter(p=>p.status==='open'&&p.plan.market===market).length,recoveryActive,guardMode:rules.mode,maxRiskPct:rules.maxRiskPct,maxLeverage:rules.maxLeverage,guardStatus:matching&&guard?(guard.allowed?'allowed':'blocked'):'not-evaluated',...(matching&&guard?{guardIssues:{violations:guard.violations?.length??0,unknown:guard.unknown?.length??0}}:{}),...(matching&&entry!==undefined&&[entry,matching.stop,matching.target,matching.size,matching.leverage].every(n=>Number.isFinite(n)&&n>0&&n<=1e12)?{plan:{side:matching.side,entry,stop:matching.stop,target:matching.target,size:matching.size,leverage:matching.leverage}}:{})};
}
