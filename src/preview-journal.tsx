import React,{useState,useRef,useEffect} from 'react';
import {supabase} from './auth';
import type {Workspace} from './workspace';
import type {Paper} from './paper';
import {decodeJournal} from './account-codec';
import {emptyJournal,snapshot,transact} from './account-transactions';
import type {Journal,AccountRow,Mutation,Store} from './account-transactions';
export type AccountController={commit:(change:Mutation)=>Promise<Journal>;refresh:()=>Promise<void>};
const errorText=(e:unknown)=>e instanceof Error?e.message:String((e as {message?:string})?.message??e);
export function PreviewJournal({userId,w,paper,onRestore,visible,controller}:{userId:string;w:Workspace;paper:Paper;onRestore:(j:Journal)=>void;visible:boolean;controller:React.RefObject<AccountController|null>}){
 const [status,S]=useState('Connecting account…'),[busy,B]=useState(false),[recovery,R]=useState(false);
 const alive=useRef(false),tail=useRef<Promise<unknown>>(Promise.resolve()),known=useRef<string|undefined>(undefined),pending=useRef(false),refreshing=useRef(false);
 const current=useRef({onRestore,w,paper});current.current={onRestore,w,paper};
 const recoveryKey=`ledger-sync-recovery-v4:${userId}`;
 const temporaryRecovery=useRef<string|null>(null);
 function recoveryCopy(){try{return sessionStorage.getItem(recoveryKey)??temporaryRecovery.current}catch{return temporaryRecovery.current}}
 function capture(j:Journal){if(!recoveryCopy()){const raw=JSON.stringify(j);temporaryRecovery.current=raw;try{sessionStorage.setItem(recoveryKey,raw)}catch{}}R(true)}
 function clearRecovery(){temporaryRecovery.current=null;try{sessionStorage.removeItem(recoveryKey)}catch{}R(false)}
 function enqueue<T,>(fn:()=>Promise<T>):Promise<T>{const job=tail.current.catch(()=>{}).then(()=>{if(!alive.current)throw Error('Account changed');return fn()});tail.current=job;return job;}
 const store:Store={
  async read(){const db=supabase!;const {data,error}=await db.from('preview_journal').select('payload,revision').eq('user_id',userId).maybeSingle();if(error)throw error;return data?{revision:data.revision,payload:decodeJournal(data.payload)}:null},
  async write(j,expected){const db=supabase!;decodeJournal(j);if(!alive.current)throw Error('Account changed');const query=expected===null?db.from('preview_journal').insert({user_id:userId,payload:j}):db.from('preview_journal').update({payload:j}).eq('user_id',userId).eq('revision',expected);const {data,error}=await query.select('payload,revision').maybeSingle();if(error){if(error.code==='23505'&&expected===null)return null;throw error;}return data?{revision:data.revision,payload:decodeJournal(data.payload)}:null;}
 };
 function apply(row:AccountRow|null,force=false){if(!alive.current)return;const rev=row?.revision??'empty';if(force||known.current!==rev){known.current=rev;const j=row?.payload??emptyJournal();try{sessionStorage.setItem(`ledger-cloud-baseline:${userId}`,snapshot(j))}catch{}current.current.onRestore(j);}}
 async function hydrate(){const row=await store.read();if(!alive.current)return;const {w,paper}=current.current;const cached:Journal={version:1,plans:w.plans,executions:w.executions,paper,recovery:w.recovery,coaching:w.coaching,reviewSettings:w.reviewSettings,...(w.guardState?{guardState:w.guardState}:{})};
  // Old versions may contain unsaved browser-only state. Keep a recovery copy but never let it replace an existing cloud account.
  if(snapshot(cached)!==snapshot(emptyJournal())&&snapshot(cached)!==snapshot(row?.payload??emptyJournal())){
   let previous:string|null=null;try{previous=sessionStorage.getItem(`ledger-cloud-baseline:${userId}`)}catch{}
   if(previous!==snapshot(cached))capture(cached);
  }
  apply(row,true);S('Account connected · live sync');
  try{sessionStorage.removeItem(`ledger-cloud-paused-v2:${userId}`);sessionStorage.removeItem(`ledger-cloud-paused:${userId}`);if(recoveryCopy())R(true)}catch{}
 }
 async function readLatest(){if(known.current===undefined)await hydrate();else{const row=await store.read();apply(row);if(alive.current)S('Account connected · live sync');}}
 function refresh(){if(refreshing.current){pending.current=true;return Promise.resolve();}refreshing.current=true;return enqueue(readLatest).catch(e=>{if(alive.current)S('Cloud connection: '+errorText(e)+' · retrying')}).finally(()=>{refreshing.current=false;if(pending.current&&alive.current){pending.current=false;void refresh()}})}
 async function commit(change:Mutation){const id=crypto.randomUUID();return enqueue(async()=>{if(known.current===undefined)await hydrate();if(alive.current){B(true);S('Submitting account change…')}
  try{const row=await transact(store,id,change);apply(row,true);if(alive.current)S('Saved to cloud · live sync');return row.payload;}
  catch(e){try{apply(await store.read())}catch{}if(alive.current)S('Account action: '+errorText(e));throw e;}finally{if(alive.current)B(false);}
 });}
 useEffect(()=>{alive.current=true;const handle={commit,refresh};controller.current=handle;const db=supabase!;const check=()=>{void refresh()};
  void refresh();const channel=db.channel(`ledger-account-v4-${userId}-${crypto.randomUUID()}`).on('postgres_changes',{event:'INSERT',schema:'public',table:'preview_journal',filter:`user_id=eq.${userId}`},check).on('postgres_changes',{event:'UPDATE',schema:'public',table:'preview_journal',filter:`user_id=eq.${userId}`},check).subscribe(st=>{if(st==='SUBSCRIBED')check()});
  // DELETE filtering is not supported by Postgres Changes; never subscribe to unfiltered deletion events. Poll own row instead.
  const timer=window.setInterval(check,3000);window.addEventListener('focus',check);document.addEventListener('visibilitychange',check);
  return()=>{alive.current=false;if(controller.current===handle)controller.current=null;window.clearInterval(timer);window.removeEventListener('focus',check);document.removeEventListener('visibilitychange',check);void db.removeChannel(channel)};
 },[userId]);
 async function remove(){if(!window.confirm('Permanently delete the cloud trading journal, positions and simulated balance on all devices?'))return;B(true);try{await enqueue(async()=>{const row=await store.read();if(row){const {data,error}=await supabase!.from('preview_journal').delete().eq('user_id',userId).eq('revision',row.revision).select('revision').maybeSingle();if(error)throw error;if(!data)throw Error('Account changed; retry deletion.');}apply(null,true);S('Cloud journal deleted.');clearRecovery()})}catch(e){S(errorText(e))}finally{if(alive.current)B(false)}}
 function download(){const raw=recoveryCopy();if(!raw)return;const url=URL.createObjectURL(new Blob([raw],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='ledger-recovered-local-journal.json';a.click();URL.revokeObjectURL(url)}
 async function recover(){if(!window.confirm('Restore the older local recovery copy only if the cloud account is empty?'))return;try{const raw=recoveryCopy();if(!raw)throw Error('No recovery copy');const backup=decodeJournal(JSON.parse(raw));await commit(j=>{if(snapshot(j)!==snapshot(emptyJournal()))throw Error('Cloud account is not empty. Export the recovery copy; it will not overwrite existing trades.');return {...backup,appliedOps:j.appliedOps}});clearRecovery()}catch(e){S(errorText(e))}}
 if(!visible)return <p className="sync-status" role="status">{status}{recovery?' · Older local backup available in Privacy & Trust':''}</p>;
 return <section className="panel"><h2>Private account journal</h2><p>Your cloud account is authoritative. Trade actions are confirmed against the latest account revision, and other signed-in devices receive updates automatically. No manual save or restore is required.</p><div className="actions"><button disabled={busy} onClick={()=>void refresh()}>Refresh account</button><button className="ghost" disabled={busy} onClick={()=>void remove()}>Delete cloud journal</button></div>{recovery&&<><p>An older browser-only journal was retained separately. It will not overwrite your cloud account.</p><div className="actions"><button onClick={download}>Export recovery copy</button><button disabled={busy} onClick={()=>void recover()}>Recover if cloud is empty</button></div></>}<p role="status">{status}</p></section>
}
