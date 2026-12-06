import React,{useState} from 'react';
import type {Workspace} from '../workspace';
import type {Paper} from '../paper';
import type {Journal} from '../account-transactions';
import type {LedgerAction} from '../behavioral-ledger';
import {getBehavior,timeline,blankNote} from '../behavioral-ledger';
import {reports,recordedViolation,summary} from '../workspace';
import {readinessGroups,sessionRecords,periodEvidence} from './discipline-evidence';
import './discipline-home.css';

function assessments(w:Workspace){return reports(w).map(r=>{const violation=recordedViolation(w,r);return {id:r.execution.id,at:r.execution.openedAt,violation,score:violation||r.match.status==='unmatched'?0:r.result?.coverage===1?r.result.score:null};});}
export function BehavioralEvidence({w,mode,onAction}:{w:Workspace;mode:'mirror'|'lantern'|'progress'|'eclipse';onAction?:(a:LedgerAction)=>Promise<void>}){
 const [guide,setGuide]=useState('focus'),[saving,setSaving]=useState(false),[status,setStatus]=useState('');
 const b=getBehavior(w), rows=assessments(w),groups=readinessGroups(b.checkIns,b.sessions,rows,Date.now());
 const last=b.checkIns.slice().sort((a,c)=>Date.parse(c.at)-Date.parse(a.at))[0];
 const violations=rows.filter(r=>r.violation).length;
 const now=Date.now();
 const recent=periodEvidence(rows.map(r=>({...r,kind:'trade',title:'Execution'})),now,30);
 const ended=b.sessions.filter(s=>s.endedAt).map(s=>({id:s.id,at:s.endedAt!,kind:'session',title:'Session completed'}));
 const currentSessions=periodEvidence(ended,now,30).length,priorSessions=periodEvidence(ended,now-30*86400000,30).length;
 const current=summary(w);
 const active=b.sessions.find(s=>!s.endedAt);
 const note=active?(b.notes['session:'+active.id]??blankNote):blankNote;
 const preparation='Before a voluntary trade, review your rationale, the invalidation condition, and when you will choose to skip it.';
 const recovery='Choose one controllable lesson from your recent decisions. Consider a voluntary break; no new trade is required.';
 const focus=w.recovery.active?'Reflect on your existing recovery goal; no new trade is required.':violations?'Review the evidence behind a recorded risk violation and choose one boundary to respect.':current.unplanned?'Review unmatched executions before making another commitment.':'Choose one controllable action, such as respecting a planned rest day or documenting your reasoning.';
 const advice=guide==='preparation'?preparation:guide==='recovery'?recovery:focus;
 async function saveFocus(){if(!onAction||!active||saving)return;const text=[note.text,advice].filter(Boolean).join('\n');if(text.length>1000){setStatus('Your session note is full. Edit it in Journal first.');return;}if(note.text.includes(advice)){setStatus('This focus is already in your session intention.');return;}setSaving(true);setStatus('');try{await onAction({type:'note',id:'session:'+active.id,expected:note,value:{...note,text}});setStatus('Added to your session intention. You can edit it in Journal.');}catch(e){setStatus(e instanceof Error?e.message:String(e));}finally{setSaving(false);}}
 return <section className="dh-evidence" aria-label="Personal behavioral evidence"><p className="dh-kicker">YOUR JOURNEY · {mode.toUpperCase()}</p><h2>{mode==='mirror'?'Mindset and recorded decisions':mode==='lantern'?'Your personal coaching context':mode==='progress'?'Development beyond profit':'Reflect without pressure'}</h2>
 <p>{focus}</p><div className="dh-metrics"><div><small>Sessions recorded</small><strong>{b.sessions.length}</strong></div><div><small>Voluntary check-ins</small><strong>{b.checkIns.length}</strong></div><div><small>Confirmed risk flags</small><strong>{violations}</strong></div><div><small>Executions opened · 30 days UTC</small><strong>{recent.length}</strong></div></div>
 {mode==='mirror'&&<><h3>Stress and execution discipline</h3><p>Only executions opened in a recorded session with an earlier check-in are included. Each group needs at least three assessed executions for an average. This is descriptive, not causal.</p><div className="dh-metrics">{groups.map(g=><div key={g.label}><small>{g.label}</small><strong>{g.average===null?'—':`${g.average}/100`}</strong><small>{g.known} assessed / {g.n} linked · {g.violations} confirmed risk flags</small></div>)}</div></>}
 {mode==='lantern'&&<><p>Local evidence summary only. {b.memory?'Optional aggregate mindset memory is enabled.':'Mindset memory is off.'} No private notes are sent by this panel. The existing AI review still requires consent.</p>{w.profile?.goal&&<p>Personal goal: {w.profile.goal}</p>}<h3>Choose a reflection</h3><label>Local guided review <select value={guide} onChange={e=>{setGuide(e.target.value);setStatus('')}}><option value="focus">Recorded behavior</option><option value="preparation">Prepare a session</option><option value="recovery">Reflect and recover</option></select></label><p>{advice}</p>{onAction&&active&&<button disabled={saving} onClick={()=>void saveFocus()}>Add this focus to my session intention</button>}{!active&&<p>Start a session from Home to save a focus. You do not need to trade.</p>}<p role="status">{status}</p></>}
 {mode==='progress'&&<><h3>Personal record keeping</h3><div className="dh-metrics"><div><small>Completed sessions · last 30 UTC days</small><strong>{currentSessions}</strong></div><div><small>Previous 30 UTC days</small><strong>{priorSessions}</strong></div></div><p>These are activity counts, not discipline ratings. A session does not imply a trade or successful outcome. Rest is valid.</p></>}
 {mode==='eclipse'&&<p>{last?`Most recent self-report: stress ${last.stress}/10, energy ${last.energy}/10. These are self-reported observations, not a readiness diagnosis.`:'No mindset check-in is required to reflect.'} Closing and reducing exposure must remain available.</p>}
 </section>;
}
export function SessionReplay({w,paper}:{w:Workspace;paper:Paper}){
 const b=getBehavior(w);const sessions=b.sessions.slice().sort((a,c)=>Date.parse(c.at)-Date.parse(a.at));const [id,setId]=useState(''),[index,setIndex]=useState(0),[showPrivate,setShowPrivate]=useState(false);
 const session=sessions.find(s=>s.id===id)??sessions[0];const journal:Journal={version:1,plans:w.plans,executions:w.executions,paper,guardState:w.guardState,recovery:w.recovery,coaching:w.coaching,reviewSettings:w.reviewSettings,behavioral:w.behavioral};
 const events=session?sessionRecords(timeline(journal),session,Date.now()):[]; const cursor=Math.max(0,Math.min(index,events.length-1));const event=events[cursor];
 return <section className="dh-evidence"><p className="dh-kicker">REPLAY · SESSION HISTORY</p><h2>Revisit the decisions around a trade.</h2>{!session?<p>No sessions recorded. Start a session in Journal; trading is optional.</p>:<><label>Recorded session <select value={session.id} onChange={e=>{setId(e.target.value);setIndex(0)}}>{sessions.map(s=><option key={s.id} value={s.id}>{new Date(s.at).toLocaleString()} · {s.endedAt?'Ended':'Active'}</option>)}</select></label><p>{events.length} timestamped records in this session window. Timing does not prove that every event was caused by this session.</p><label><input type="checkbox" checked={showPrivate} onChange={e=>setShowPrivate(e.target.checked)}/> Show private context on this screen</label>{showPrivate&&<><p>Session intention: {b.notes['session:'+session.id]?.text||'Not recorded'}</p><p>End reflection: {b.notes['end:'+session.id]?.text||'Not recorded'}</p></>}{event&&<><div className="dh-playback"><button disabled={!cursor} onClick={()=>setIndex(cursor-1)}>Previous</button><input aria-label="Session replay step" type="range" min={0} max={Math.max(0,events.length-1)} value={cursor} onChange={e=>setIndex(Number(e.target.value))}/><button disabled={cursor>=events.length-1} onClick={()=>setIndex(cursor+1)}>Next</button></div><p>{cursor+1} / {events.length} · {new Date(event.at).toLocaleString()}</p><h3>{event.title}</h3><p>{!showPrivate&&['mindset','recovery','coaching','plan','correction','goal','behavior'].includes(event.kind)?'Private record · reveal here or inspect in Journal.':event.detail}</p><details><summary>Session event index</summary>{events.map((e,i)=><button className="dh-event" key={e.id} onClick={()=>setIndex(i)} aria-pressed={i===cursor}>{new Date(e.at).toLocaleTimeString()} · {e.title}</button>)}</details></>}</>}</section>;
}
