import type {Plan} from './engine.ts';
export function previewGeometry(plan: Plan, anchor?: number, fixed?: {low:number;high:number}) {
 const positive=(v:number|undefined): v is number=>typeof v==='number'&&Number.isFinite(v)&&v>0;
 const values=[plan.entry,plan.stop,plan.target,plan.entryMin,plan.entryMax].filter(positive);
 const center=positive(anchor)?anchor:values[0]??1;
 const low=fixed?.low??Math.max(0,Math.min(center*.95,...values)*.98);
 const high=fixed?.high??Math.max(center*1.05,...values)*1.02;
 const y=(p:number,fallback:number)=>positive(p)?Math.max(25,Math.min(345,36+300*(high-p)/(high-low))):fallback;
 return {low,high,entryY:y(plan.entry,186),targetY:y(plan.target,plan.side==='long'?36:336),stopY:y(plan.stop,plan.side==='long'?336:36)};
}
export function previewPrice(y:number,scale:{low:number;high:number}) {return Math.max(0,Number((scale.high-(y-36)/300*(scale.high-scale.low)).toPrecision(9)));}
