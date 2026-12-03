import React,{useState,useRef,useEffect} from 'react';
import {canonical} from './journal-sync';
import {supabase} from './auth';
import type {Workspace} from './workspace';
import type {Paper} from './paper';
import {freshPaper} from './paper';
import {bootstrapDecision,refreshDecision,writeDecision,transientCloudError} from './cloud-policy';
import {decodePaper,restorePaper} from './paper-persistence';
import type {JournalData} from './paper-persistence';
import {validatePlan} from './engine';
import type {Plan,Execution} from './engine';
export function decodeJournal(value:unknown):JournalData{
 const d=value as {version:number;plans:Plan[];executions:Execution[];paper?:Paper};
 if(!d||d.version!==1||!Array.isArray(d.plans)||!Array.isArray(d.executions)||d.plans.length>500||d.executions.length>500)throw Error('Invalid journal backup');
 const str=(x:unknown)=>typeof x==='string'&&x.length>0&&x.length<=2000;
 for(const p of d.plans){if(!p||![p.id,p.accountId,p.market,p.rationale,p.committedAt].every(str)||validatePlan(p).length)throw Error('Invalid saved plan');}
 for(const e of d.executions){if(!e||![e.id,e.accountId,e.market,e.openedAt].every(str)||!['long','short'].includes(e.side)||!['simulation','solana','metatrader'].includes(e.source)||!Number.isFinite(Date.parse(e.openedAt))||![e.entry,e.size].every(n=>Number.isFinite(n)&&n>0)||[e.leverage,e.exit,e.pnl].some(n=>n!==undefined&&!Number.isFinite(n)))throw Error('Invalid saved execution');}
 if(new Set(d.plans.map(p=>p.id)).size!==d.plans.length||new Set(d.executions.map(e=>e.id)).size!==d.executions.length)throw Error('Duplicate journal records');
 return {plans:d.plans,executions:d.executions,...(d.paper===undefined?{}:{paper:decodePaper(d.paper)})};
}
type Payload={version:1;plans:Plan[];executions:Execution[];paper:Paper};
type Remote={payload:unknown;revision:string};
export function PreviewJournal({userId,w,paper,onRestore,visible,autoStart,onReady}:{userId:string;w:Workspace;paper:Paper;onRestore:(j:JournalData&{paper:Paper})=>void;visible:boolean;autoStart:boolean;onReady:(ready:boolean)=>void}){
 const [busy,B]=useState(false),[msg,M]=useState(''),[auto,A]=useState(false),[retrying,RT]=useState(false);
 const storageKey=`ledger-cloud-baseline:${userId}`;
 const pauseKey=`ledger-cloud-paused-v2:${userId}`;
 const empty=canonical({version:1,plans:[],executions:[],paper:freshPaper()});
 function remembered(){try{return sessionStorage.getItem(storageKey)}catch{return null}}
 function paused(){try{return sessionStorage.getItem(pauseKey)==='1'}catch{return false}}
 function pause(value:boolean){try{if(value)sessionStorage.setItem(pauseKey,'1');else sessionStorage.removeItem(pauseKey)}catch{}}
 const retryTimer=useRef<number|undefined>(undefined),retryRef=useRef<()=>void>(()=>{}),pendingPoll=useRef(false),pollRef=useRef<()=>void>(()=>{}),lock=useRef(false),baseline=useRef<{revision:string|null;fingerprint:string}|null>(null),latest=useRef<Payload>({version:1,plans:w.plans,executions:w.executions,paper}),mounted=useRef(true);
 latest.current={version:1,plans:w.plans,executions:w.executions,paper};const fingerprint=canonical(latest.current);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;window.clearTimeout(retryTimer.current)}},[]);
 function setBase(revision:string|null,fingerprint:string){baseline.current={revision,fingerprint};try{sessionStorage.setItem(storageKey,fingerprint)}catch{}}
 async function remote():Promise<Remote|null>{const {data,error}=await supabase!.from('preview_journal').select('payload,revision').eq('user_id',userId).maybeSingle();if(error)throw error;return data as Remote|null;}
 async function write(payload:Payload,expected:string|null){decodeJournal(payload);const db=supabase!;const query=expected===null?db.from('preview_journal').insert({user_id:userId,payload}):db.from('preview_journal').update({payload}).eq('user_id',userId).eq('revision',expected);const {data,error}=await query.select('revision').maybeSingle();if(error)throw error;if(!data)throw Error('Cloud journal changed on another device; restore or export before resuming.');if(mounted.current)setBase(data.revision,canonical(payload));}
 async function action(kind:'save'|'load'|'delete'|'enable'|'sync'|'boot'|'poll'){if(!supabase)return;if(lock.current){if(kind==='poll')pendingPoll.current=true;return;}lock.current=true;B(true);if(kind!=='poll')M('');const payload=latest.current;const before=canonical(payload);try{
 const {data,error:authError}=await supabase.auth.getUser();if(authError)throw authError;if(data.user?.id!==userId||!mounted.current)throw Error('Session changed');const row=await remote();if(!mounted.current)return;
 if(kind==='boot'||kind==='poll'){
 if(kind==='poll'&&baseline.current&&(row?.revision??null)===baseline.current.revision)return;
 if(canonical(latest.current)!==before){if(kind==='poll')return;throw Error('Local journal changed during cloud check. Export before restoring.');}
 const saved=row?decodeJournal(row.payload):null;
 const restored=saved?{...saved,paper:restorePaper(saved.paper,payload.paper)}:null;
 const cloud=restored?canonical({version:1,...restored}):null;
 if(kind==='boot'){
 const decision=bootstrapDecision(before,cloud,empty,remembered());
 if(decision==='conflict')throw Error('Local and cloud journals differ. Export local data, then restore or save explicitly.');
 if(decision==='upload'){await write(payload,null);M('Local journal uploaded.');}
 else if(decision==='load'&&restored){setBase(row!.revision,cloud!);onRestore(restored);M('Cloud account restored automatically.');}
 else {setBase(row?.revision??null,before);M('Cloud account connected.');}
 A(true);pause(false);
 }else{
 const base=baseline.current;if(!base)return;
 const decision=refreshDecision(before,base.fingerprint,(row?.revision??null)!==base.revision);
 if(decision==='conflict')throw Error('Cloud journal changed on another device. Auto-save paused; export local data before restoring.');
 if(decision==='load'){if(!row||!restored){pause(true);throw Error('Cloud journal was deleted on another device. Local backup retained; auto-save paused.');}setBase(row.revision,cloud!);onRestore(restored);M('Account updated from another device.');}
 }
 }
 if(kind==='enable'){if(row){const saved=decodeJournal(row.payload);if(canonical({version:1,...saved,paper:restorePaper(saved.paper,payload.paper)})!==before)throw Error('Cloud and local journals differ. Export local data if needed, then restore the cloud journal before enabling auto-save.');}else if(payload.plans.length||payload.executions.length||payload.paper.positions.length){if(!window.confirm('Enable auto-save and upload your current journal?'))return;await write(payload,null);}
 if(!row&&!payload.plans.length&&!payload.executions.length&&!payload.paper.positions.length)setBase(null,before);else if(row)setBase(row.revision,before);A(true);pause(false);M('Automatic saving enabled.');}
 if(kind==='sync'){const base=baseline.current;if(!base)return;const decision=writeDecision(before,base.fingerprint,row?canonical(row.payload):null,base.revision,row?.revision??null);if(decision==='conflict')throw Error('Cloud journal changed on another device. Auto-save paused; export local data before restoring.');if(decision==='ack'){setBase(row!.revision,before);M('Account saved to cloud.');}if(decision==='insert'||decision==='update'){await write(payload,base.revision);M('Account saved to cloud.');}}
 if(kind==='save'){if(!window.confirm('Replace the cloud journal with your current plans, execution records and paper account?'))return;await write(payload,row?.revision??null);pause(false);A(true);M('Preview journal saved. Auto-save on.');}
 if(kind==='load'){A(false);if(!row)throw Error('No saved journal');const j=decodeJournal(row.payload);if(canonical(latest.current)!==before)throw Error('Local journal changed while loading; try again.');const restored={...j,paper:restorePaper(j.paper,payload.paper)};if(!window.confirm('Replace current plans, journal records and paper account?'))return;onRestore(restored);setBase(row.revision,canonical({version:1,...restored}));pause(false);A(true);M('Preview journal restored. Auto-save on.');}
 if(kind==='delete'){A(false);pause(true);if(!window.confirm('Delete the saved cloud journal and stop auto-save?'))return;if(row){const {data,error}=await supabase.from('preview_journal').delete().eq('user_id',userId).eq('revision',row.revision).select('revision').maybeSingle();if(error)throw error;if(!data)throw Error('Cloud journal changed on another device; deletion cancelled.');}baseline.current=null;try{sessionStorage.removeItem(storageKey)}catch{}M('Saved journal deleted.');}
 }catch(e){if(!mounted.current)return;if(['boot','sync','poll'].includes(kind)&&transientCloudError(e)){RT(true);M('Cloud connection interrupted; retrying automatically. Local backup retained.');window.clearTimeout(retryTimer.current);retryTimer.current=window.setTimeout(()=>{RT(false);retryRef.current()},3000);}else{A(false);pause(true);M(e instanceof Error?e.message:String((e as {message?:string})?.message||'Journal operation failed'))}}finally{lock.current=false;if(mounted.current){B(false);if(pendingPoll.current){pendingPoll.current=false;queueMicrotask(()=>pollRef.current());}}}}
 // Realtime is a notification, never an authority: fetch the RLS-protected row
 // and compare its revision before replacing local state.
 const clean=baseline.current?.fingerprint===fingerprint;
 pollRef.current=()=>{if(mounted.current&&auto&&!paused()&&!retrying&&baseline.current?.fingerprint===canonical(latest.current))void action('poll')};
 retryRef.current=()=>{if(!mounted.current||paused())return;if(!auto)void action('boot');else if(baseline.current?.fingerprint===canonical(latest.current))void action('poll');else void action('sync')};
 useEffect(()=>{onReady(auto&&!busy&&!retrying&&clean);},[auto,busy,retrying,clean,onReady]);
 useEffect(()=>{if(autoStart&&!paused())void action('boot');},[]);
 useEffect(()=>{if(!auto||!supabase)return;const db=supabase;const check=()=>pollRef.current();
 const channel=db.channel(`ledger-account-${userId}-${crypto.randomUUID()}`).on('postgres_changes',{event:'INSERT',schema:'public',table:'preview_journal',filter:`user_id=eq.${userId}`},check).on('postgres_changes',{event:'UPDATE',schema:'public',table:'preview_journal',filter:`user_id=eq.${userId}`},check).subscribe(status=>{if(status==='SUBSCRIBED')check()});
 const id=window.setInterval(check,3000);window.addEventListener('focus',check);document.addEventListener('visibilitychange',check);
 return()=>{window.clearInterval(id);window.removeEventListener('focus',check);document.removeEventListener('visibilitychange',check);void db.removeChannel(channel)};
 },[auto,userId]);
 // No debounce: send each committed local change immediately. A later change
 // during an in-flight write will be picked up after the response.
 useEffect(()=>{if(!auto||busy||retrying||clean)return;void action('sync')},[auto,busy,retrying,clean,fingerprint]);
 if(!visible)return auto||msg?<p className="sync-status" role="status">{busy?'Synchronizing account…':msg||'Cloud auto-save enabled'}{auto?(!retrying&&clean?' · Cloud synced':' · Pending cloud confirmation'):''}</p>:null;
 return <section className="panel"><h2>Private preview journal</h2><p>Signed-in journals automatically load and sync by default. Live account updates use Supabase Realtime, with a three-second reconciliation fallback. Changes are not confirmed until saved to the cloud. Pause auto-save here if desired. Plans, execution records and the complete simulated paper account are stored. Rules and reflections are not restored. Older backups may not contain positions. Concurrent changes pause auto-save instead of silently overwriting.</p><div className="actions"><button disabled={busy} onClick={()=>auto?(A(false),pause(true)):action('enable')}>{auto?'Pause auto-save':'Enable auto-save'}</button><button disabled={busy} onClick={()=>action('save')}>Save journal</button><button disabled={busy} onClick={()=>action('load')}>Restore journal</button><button className="ghost" disabled={busy} onClick={()=>action('delete')}>Delete saved journal</button></div><p role="status">{busy?'Working…':msg}{auto?(!retrying&&clean?' · Cloud synced':' · Pending cloud confirmation'):''}</p></section>
}
