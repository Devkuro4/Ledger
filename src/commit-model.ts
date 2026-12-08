import type {Plan,Execution} from './engine.ts';
export type Platform='simulation'|'solana'|'metatrader'|'snapshot';
export type Mood='calm'|'focused'|'anxious'|'frustrated'|'excited'|'tired';
export type PlanState='draft'|'committed'|'matched'|'completed'|'cancelled'|'expired'|'superseded';
export type Commitment={platform?:Platform;entryMin?:number;entryMax?:number;unitMultiplier?:number;riskLimit?:number;mood?:Mood;setup?:string;draft?:true;expiresAt?:string;cancelledAt?:string;supersedes?:string};
export const platformOf=(p:Plan):Platform|undefined=>p.platform??(p.accountId==='preview'?'simulation':undefined);
export const bounds=(p:Plan)=>[p.entryMin??p.entry,p.entryMax??p.entry] as const;
export function commitmentIssues(p:Plan):string[]{
 const out:string[]=[];const [lo,hi]=bounds(p);const positive=(n:unknown)=>typeof n==='number'&&Number.isFinite(n)&&n>0;
 if(!positive(lo)||!positive(hi)||lo>hi||p.entry<lo||p.entry>hi)out.push('Invalid entry range');
 if(!(p.side==='long'?p.stop<lo&&p.target>hi:p.stop>hi&&p.target<lo))out.push('Stop and target must be beyond the entire entry range');
 if(p.platform!==undefined&&!['simulation','solana','metatrader','snapshot'].includes(p.platform))out.push('Invalid platform');
 if(p.platform==='simulation'&&(p.accountId!=='preview'||(p.unitMultiplier??1)!==1))out.push('Paper plans use the preview account and base units');
 if(p.platform&&p.platform!=='simulation'&&p.accountId==='preview')out.push('Enter an external account reference');
 if(p.unitMultiplier!==undefined&&!positive(p.unitMultiplier))out.push('Invalid instrument multiplier');
 if(p.riskLimit!==undefined&&!positive(p.riskLimit))out.push('Invalid planned risk limit');
 if(p.platform&&!p.draft&&p.riskLimit===undefined)out.push('Planned risk limit required');
 if((p.platform==='metatrader'||p.platform==='snapshot')&&!p.draft&&p.unitMultiplier===undefined)out.push('Instrument multiplier required');
 if(p.platform==='solana'&&p.unitMultiplier!==undefined&&p.unitMultiplier!==1)out.push('Solana plans use base units');
 if(p.mood!==undefined&&!['calm','focused','anxious','frustrated','excited','tired'].includes(p.mood))out.push('Invalid mood');
 if(p.setup!==undefined&&(typeof p.setup!=='string'||p.setup.length>100))out.push('Invalid setup name');
 if(p.draft!==undefined&&p.draft!==true)out.push('Invalid draft state');
 for(const t of [p.expiresAt,p.cancelledAt])if(t!==undefined&&(typeof t!=='string'||!Number.isFinite(Date.parse(t))||Date.parse(t)<Date.parse(p.committedAt)))out.push('Invalid lifecycle timestamp');
 if(p.supersedes!==undefined&&(typeof p.supersedes!=='string'||!p.supersedes||p.supersedes===p.id))out.push('Invalid revision reference');
 const m=plannedMetrics(p);if(p.platform&&!p.draft&&(m.risk===null||m.reward===null||m.ratio===null))out.push('Risk and reward must be calculable');if(p.riskLimit!==undefined&&m.risk!==null&&m.risk>p.riskLimit+1e-9)out.push('Worst-case planned risk exceeds the risk limit');
 return out;
}
export function plannedMetrics(p:Plan){const [lo,hi]=bounds(p);const worst=p.side==='long'?hi:lo;const distance=Math.abs(worst-p.stop),rewardDistance=Math.abs(p.target-worst);const multiplier=p.unitMultiplier??(['metatrader','snapshot'].includes(platformOf(p)??'')?null:1);const valid=[lo,hi,p.stop,p.target,p.size].every(n=>Number.isFinite(n)&&n>0)&&lo<=hi&&(p.side==='long'?p.stop<lo&&p.target>hi:p.stop>hi&&p.target<lo);const finite=(n:number)=>Number.isFinite(n)&&n>=0?n:null;return {risk:!valid||multiplier===null||multiplier<=0?null:finite(distance*p.size*multiplier),reward:!valid||multiplier===null||multiplier<=0?null:finite(rewardDistance*p.size*multiplier),ratio:valid&&distance>0?finite(rewardDistance/distance):null};}
export function activeAt(p:Plan,plans:Plan[],at:number){return !p.draft&&Date.parse(p.committedAt)<=at&&(!p.cancelledAt||Date.parse(p.cancelledAt)>at)&&(!p.expiresAt||Date.parse(p.expiresAt)>at)&&!plans.some(n=>n.supersedes===p.id&&!n.draft&&Date.parse(n.committedAt)<=at);}
export function planState(p:Plan,plans:Plan[],executions:Execution[],positions:{plan:{id:string};status:string}[],now=Date.now()):PlanState{
 const pos=positions.find(x=>x.plan.id===p.id);const linked=executions.filter(e=>e.planId===p.id);if(pos?.status==='closed'||linked.some(e=>e.closedAt))return 'completed';if(pos||linked.length)return 'matched';if(p.cancelledAt)return 'cancelled';if(plans.some(n=>n.supersedes===p.id&&!n.draft))return 'superseded';if(p.draft)return 'draft';if(p.expiresAt&&Date.parse(p.expiresAt)<=now)return 'expired';return 'committed';
}
export function freshCommitment(p:Plan,id:string,at:string):Plan{const {draft,cancelledAt,expiresAt,supersedes,mood,...rest}=p;const duration=expiresAt?Date.parse(expiresAt)-Date.parse(p.committedAt):0;return {...rest,id,committedAt:at,...(duration>0?{expiresAt:new Date(Date.parse(at)+duration).toISOString()}:{})};}
