import React,{useState} from 'react';
import {supabase} from './auth';
import type {Workspace} from './workspace';
import {validatePlan} from './engine';
import type {Plan,Execution} from './engine';
export function decodeJournal(value:unknown):{plans:Plan[];executions:Execution[]}{
 const d=value as {version:number;plans:Plan[];executions:Execution[]};
 if(!d||d.version!==1||!Array.isArray(d.plans)||!Array.isArray(d.executions)||d.plans.length>500||d.executions.length>500)throw Error('Invalid journal backup');
 const str=(x:unknown)=>typeof x==='string'&&x.length>0&&x.length<=2000;
 for(const p of d.plans){if(!p||![p.id,p.accountId,p.market,p.rationale,p.committedAt].every(str)||validatePlan(p).length)throw Error('Invalid saved plan');}
 for(const e of d.executions){if(!e||![e.id,e.accountId,e.market,e.openedAt].every(str)||!['long','short'].includes(e.side)||!['simulation','solana','metatrader'].includes(e.source)||!Number.isFinite(Date.parse(e.openedAt))||![e.entry,e.size].every(n=>Number.isFinite(n)&&n>0)||[e.leverage,e.exit,e.pnl].some(n=>n!==undefined&&!Number.isFinite(n)))throw Error('Invalid saved execution');}
 if(new Set(d.plans.map(p=>p.id)).size!==d.plans.length||new Set(d.executions.map(e=>e.id)).size!==d.executions.length)throw Error('Duplicate journal records');
 return {plans:d.plans,executions:d.executions};
}
export function PreviewJournal({userId,w,onRestore}:{userId:string;w:Workspace;onRestore:(j:{plans:Plan[];executions:Execution[]})=>void}){
 const [busy,B]=useState(false),[msg,M]=useState('');
 async function action(kind:'save'|'load'|'delete'){if(!supabase||busy)return;B(true);M('');try{const {data}=await supabase.auth.getUser();if(data.user?.id!==userId)throw Error('Session changed');
 if(kind==='save'){const payload={version:1,plans:w.plans,executions:w.executions};decodeJournal(payload);if(!window.confirm('Replace your saved preview journal with the current plans and execution records?'))return;const {error}=await supabase.from('preview_journal').upsert({user_id:userId,payload,updated_at:new Date().toISOString()});if(error)throw error;M('Preview journal saved.');}
 if(kind==='load'){const {data,error}=await supabase.from('preview_journal').select('payload').eq('user_id',userId).maybeSingle();if(error)throw error;if(!data)throw Error('No saved journal');const j=decodeJournal(data.payload);if(!window.confirm('Replace current plans and journal records? Open paper positions are not restored.'))return;onRestore(j);M('Preview journal restored.');}
 if(kind==='delete'){if(!window.confirm('Delete the saved cloud journal?'))return;const {error}=await supabase.from('preview_journal').delete().eq('user_id',userId);if(error)throw error;M('Saved journal deleted.');}
 }catch(e){M(e instanceof Error?e.message:String((e as {message?:string})?.message||'Journal operation failed'))}finally{B(false)}}
 return <section className="panel"><h2>Private preview journal</h2><p>Save or restore plans and simulated or user-reported execution records. Not verified blockchain fills. Open paper positions, rules and private reflections are not saved. Saving replaces the previous backup.</p><div className="actions"><button disabled={busy} onClick={()=>action('save')}>Save journal</button><button disabled={busy} onClick={()=>action('load')}>Restore journal</button><button className="ghost" disabled={busy} onClick={()=>action('delete')}>Delete saved journal</button></div><p role="status">{msg}</p></section>
}
