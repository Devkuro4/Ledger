export type GoalStatus='active'|'completed'|'paused';
export type GoalChange={at:string;status:GoalStatus;reflection:string};
export type PersonalGoal={id:string;title:string;createdAt:string;history:GoalChange[]};
export type GoalAction={type:'goal-create';id:string;at:string;title:string}|{type:'goal-update';id:string;at:string;expected:GoalChange;status:GoalStatus;reflection:string}|{type:'goal-delete';id:string};
const status=(x:unknown):x is GoalStatus=>x==='active'||x==='completed'||x==='paused';
const time=(x:unknown):x is string=>typeof x==='string'&&Number.isFinite(Date.parse(x));
const text=(x:unknown,n:number):x is string=>typeof x==='string'&&x.length<=n;
const id=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9-]{1,80}$/.test(x);
export function validateGoals(value:unknown):value is PersonalGoal[]{return Array.isArray(value)&&value.length<=100&&new Set(value.map(g=>g?.id)).size===value.length&&value.every(g=>g&&id(g.id)&&text(g.title,200)&&g.title.trim()&&time(g.createdAt)&&Array.isArray(g.history)&&g.history.length>=1&&g.history.length<=100&&g.history.every((h:GoalChange,i:number)=>h&&time(h.at)&&status(h.status)&&text(h.reflection,1000)&&Date.parse(h.at)>=(i?Date.parse(g.history[i-1].at):Date.parse(g.createdAt))));}
export function updateGoals(goals:PersonalGoal[],a:GoalAction):PersonalGoal[]{
 if(!validateGoals(goals)||!id(a.id))throw Error('Invalid personal goal.');
 const current=goals.find(g=>g.id===a.id);
 if(a.type==='goal-delete')return goals.filter(g=>g.id!==a.id);
 if(!time(a.at))throw Error('Invalid goal time.');
 if(a.type==='goal-create'){if(current){if(current.title===a.title.trim()&&current.createdAt===a.at)return goals;throw Error('Goal already exists.');}if(goals.length>=100||!text(a.title,200)||!a.title.trim())throw Error('Enter a goal of 1–200 characters; maximum 100 goals.');return [...goals,{id:a.id,title:a.title.trim(),createdAt:a.at,history:[{at:a.at,status:'active',reflection:''}]}];}
 if(!current)throw Error('Goal no longer exists.');const last=current.history.at(-1)!;
 if(last.at!==a.expected.at||last.status!==a.expected.status||last.reflection!==a.expected.reflection)throw Error('Goal changed on another device. Review and retry.');
 if(!status(a.status)||!text(a.reflection,1000)||Date.parse(a.at)<Date.parse(last.at)||current.history.length>=100)throw Error('Invalid or full goal history.');
 return goals.map(g=>g.id===a.id?{...g,history:[...g.history,{at:a.at,status:a.status,reflection:a.reflection.trim()}]}:g);
}
