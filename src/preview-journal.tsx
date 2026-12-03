import React,{useState,useRef,useEffect} from 'react';
import {canonical,syncDecision} from './journal-sync';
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
type Payload={version:1;plans:Plan[];executions:Execution[]};
type Remote={payload:unknown;revision:string};
export function PreviewJournal({userId,w,onRestore,visible}:{userId:string;w:Workspace;onRestore:(j:{plans:Plan[];executions:Execution[]})=>void;visible:boolean}){
 const [busy,B]=useState(false),[msg,M]=useState(''),[auto,A]=useState(false);
 const lock=useRef(false),baseline=useRef<{revision:string|null;fingerprint:string}|null>(null),latest=useRef<Payload>({version:1,plans:w.plans,executions:w.executions}),mounted=useRef(true);
 latest.current={version:1,plans:w.plans,executions:w.executions};const fingerprint=canonical(latest.current);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[]);
 async function remote():Promise<Remote|null>{const {data,error}=await supabase!.from('preview_journal').select('payload,revision').eq('user_id',userId).maybeSingle();if(error)throw error;return data as Remote|null;}
 async function write(payload:Payload,expected:string|null){decodeJournal(payload);const db=supabase!;const query=expected===null?db.from('preview_journal').insert({user_id:userId,payload}):db.from('preview_journal').update({payload}).eq('user_id',userId).eq('revision',expected);const {data,error}=await query.select('revision').maybeSingle();if(error)throw error;if(!data)throw Error('Cloud journal changed on another device; restore or export before resuming.');baseline.current={revision:data.revision,fingerprint:canonical(payload)};}
 async function action(kind:'save'|'load'|'delete'|'enable'|'sync'){if(!supabase||lock.current)return;lock.current=true;B(true);M('');const payload=latest.current;const before=canonical(payload);try{
 const {data}=await supabase.auth.getUser();if(data.user?.id!==userId||!mounted.current)throw Error('Session changed');const row=await remote();if(!mounted.current)return;
 if(kind==='enable'){if(row){const saved=decodeJournal(row.payload);if(canonical({version:1,...saved})!==before)throw Error('Cloud and local journals differ. Export local data if needed, then restore the cloud journal before enabling auto-save.');}else if(payload.plans.length||payload.executions.length){if(!window.confirm('Enable auto-save and upload your current journal?'))return;await write(payload,null);}
 if(!row&&!payload.plans.length&&!payload.executions.length)baseline.current={revision:null,fingerprint:before};else if(row)baseline.current={revision:row.revision,fingerprint:before};A(true);M('Automatic saving enabled for this session.');}
 if(kind==='sync'){const base=baseline.current;if(!base)return;const decision=syncDecision(base.revision,row?.revision??null,before!==base.fingerprint);if(decision==='conflict')throw Error('Cloud journal changed on another device. Auto-save paused; export local data before restoring.');if(decision==='insert'||decision==='update'){await write(payload,base.revision);M('Journal automatically saved.');}}
 if(kind==='save'){if(!window.confirm('Replace the cloud journal with your current plans and execution records?'))return;await write(payload,row?.revision??null);M('Preview journal saved.');}
 if(kind==='load'){A(false);if(!row)throw Error('No saved journal');const j=decodeJournal(row.payload);if(canonical(latest.current)!==before)throw Error('Local journal changed while loading; try again.');if(!window.confirm('Replace current plans and journal records? Open paper positions are not restored.'))return;onRestore(j);baseline.current={revision:row.revision,fingerprint:canonical({version:1,...j})};M('Preview journal restored.');}
 if(kind==='delete'){A(false);if(!window.confirm('Delete the saved cloud journal and stop auto-save?'))return;if(row){const {data,error}=await supabase.from('preview_journal').delete().eq('user_id',userId).eq('revision',row.revision).select('revision').maybeSingle();if(error)throw error;if(!data)throw Error('Cloud journal changed on another device; deletion cancelled.');}baseline.current=null;M('Saved journal deleted.');}
 }catch(e){A(false);M(e instanceof Error?e.message:String((e as {message?:string})?.message||'Journal operation failed'))}finally{lock.current=false;B(false)}}
 useEffect(()=>{if(!auto||busy||baseline.current?.fingerprint===fingerprint)return;const id=window.setTimeout(()=>void action('sync'),1000);return()=>window.clearTimeout(id)},[auto,busy,fingerprint]);
 if(!visible)return auto||msg?<p className="sync-status" role="status">{busy?'Saving journal…':msg||'Cloud auto-save enabled'}{auto?' · Auto-save on':''}</p>:null;
 return <section className="panel"><h2>Private preview journal</h2><p>Optional automatic cloud saving for this signed-in session. Restore before enabling on another device. Only plans and execution records are stored; open paper positions, rules and reflections are not restored. Concurrent changes pause auto-save instead of silently overwriting.</p><div className="actions"><button disabled={busy} onClick={()=>auto?A(false):action('enable')}>{auto?'Pause auto-save':'Enable auto-save'}</button><button disabled={busy} onClick={()=>action('save')}>Save journal</button><button disabled={busy} onClick={()=>action('load')}>Restore journal</button><button className="ghost" disabled={busy} onClick={()=>action('delete')}>Delete saved journal</button></div><p role="status">{busy?'Working…':msg}{auto?' · Auto-save on':''}</p></section>
}
