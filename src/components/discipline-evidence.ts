/** Pure helpers: use UTC for daily reports and explicit time boundaries for sessions. */
export type SessionWindow = { id: string; at: string; endedAt?: string };
export type TimedRecord = { id: string; at: string; kind: string; title: string };
export type ReadinessRecord = { id: string; at: string; sessionId?: string; stress: number; energy: number; confidence: number };
export type Assessment = { id: string; at: string; score: number | null; violation: boolean };
export function utcDay(at: string): string { const t=Date.parse(at); return Number.isFinite(t)?new Date(t).toISOString().slice(0,10):''; }
export function inSession(at: string, session: SessionWindow, asOf: number): boolean {
 const t=Date.parse(at),start=Date.parse(session.at),end=session.endedAt?Date.parse(session.endedAt):asOf;
 return Number.isFinite(t)&&Number.isFinite(start)&&Number.isFinite(end)&&t>=start&&t<=end&&t<=asOf;
}
export function sessionRecords<T extends TimedRecord>(records:T[],session:SessionWindow,asOf:number):T[]{return records.filter(r=>inSession(r.at,session,asOf)).slice().sort((a,b)=>Date.parse(a.at)-Date.parse(b.at)||a.id.localeCompare(b.id));}
export function readinessGroups(checkIns:ReadinessRecord[],sessions:SessionWindow[],assessments:Assessment[],asOf:number){
 const groups=[{label:'Reported high stress',n:0,known:0,violations:0,sum:0},{label:'Reported lower stress',n:0,known:0,violations:0,sum:0}];
 for(const a of assessments){
  const session=sessions.filter(s=>inSession(a.at,s,asOf)).sort((x,y)=>Date.parse(y.at)-Date.parse(x.at))[0]; if(!session)continue;
  const check=checkIns.filter(c=>c.sessionId===session.id&&inSession(c.at,session,asOf)&&Date.parse(c.at)<=Date.parse(a.at)).sort((x,y)=>Date.parse(y.at)-Date.parse(x.at))[0];if(!check)continue;
  const g=groups[check.stress>=7?0:1];g.n++;if(a.violation)g.violations++;if(a.score!==null&&Number.isFinite(a.score)){g.known++;g.sum+=a.score;}
 }
 return groups.map(({sum,...g})=>({...g,average:g.known>=3?Math.round(sum/g.known):null}));
}
export function periodEvidence(records:TimedRecord[],asOf:number,days:number){const end=new Date(asOf);end.setUTCHours(0,0,0,0); const start=end.getTime()-(days-1)*86400000;return records.filter(r=>{const t=Date.parse(r.at);return Number.isFinite(t)&&t>=start&&t<=asOf;});}

/** Readiness is an optional advisory based on self-report, never a gate. */
export function readinessAdvice(checkIns:ReadinessRecord[],sessions:SessionWindow[],asOf:number):string|null {
 const active=sessions.find(s=>!s.endedAt&&inSession(s.at,s,asOf));
 const latest=checkIns.filter(c=>Date.parse(c.at)<=asOf&&utcDay(c.at)===utcDay(new Date(asOf).toISOString())&&(!active||c.sessionId===active.id)).sort((a,b)=>Date.parse(b.at)-Date.parse(a.at))[0];
 if(!latest)return null;
 if(latest.stress>=7&&latest.energy<=3)return 'Your latest voluntary check-in reports high stress and low energy. Consider a review or a break before new exposure.';
 if(latest.stress>=7)return 'Your latest voluntary check-in reports high stress. Consider reviewing your boundaries before new exposure.';
 if(latest.energy<=3)return 'Your latest voluntary check-in reports low energy. Consider a review or a break before new exposure.';
 return null;
}
export type CoachRecord={at:string;key:string;text:string};
export type CoachCache=CoachRecord&{previous?:CoachRecord[]};
export type CoachArchiveRow={id:string;at:string;kind:'coaching';title:string;detail:string};
export function coachRecords(cache?:CoachCache):CoachRecord[]{return cache?[cache,...(cache.previous??[])]:[];}
export function coachId(c:CoachRecord){return `coach-archive:${c.at}:${c.key}`;}
const sameReview=(a:CoachRecord,b:CoachRecord)=>a.at===b.at&&a.key===b.key;
/** Only archive reviews that were already saved with consent and fell out of the recent cache. */
export function evictedReviews(before?:CoachCache,after?:CoachCache):CoachArchiveRow[]{
 if(!after)return [];
 const current=coachRecords(after);
 return coachRecords(before).filter(c=>!current.some(n=>sameReview(c,n))).map(c=>({id:coachId(c),at:c.at,kind:'coaching',title:'Lantern review · archived',detail:c.text}));
}
export function clearCoachNotes<T>(notes:Record<string,T>):Record<string,T>{return Object.fromEntries(Object.entries(notes).filter(([k])=>!k.startsWith('coach:')&&!k.startsWith('coach-archive:')));}
/** Recent review indices change when a new review arrives; retain the note with its review. */
export function remapCoachNotes<T>(notes:Record<string,T>,before?:CoachCache,after?:CoachCache):Record<string,T>{
 if(!after)return clearCoachNotes(notes);
 const old=coachRecords(before),next=coachRecords(after),out={...notes};
 const moves=old.flatMap((c,i)=>{const key=`coach:${c.at}:${c.key}:${i}`;const targetIndex=next.findIndex(n=>sameReview(c,n));const target=targetIndex<0?coachId(c):`coach:${c.at}:${c.key}:${targetIndex}`;return Object.hasOwn(notes,key)&&target!==key?[{key,target,value:notes[key]}]:[];});
 for(const m of moves)delete out[m.key];
 for(const m of moves){if(!Object.hasOwn(out,m.target))out[m.target]=m.value;else if(!Object.hasOwn(out,m.key))out[m.key]=m.value;}
 return out;
}
