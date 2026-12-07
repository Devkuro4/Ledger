import React,{useEffect,useRef,useState} from 'react';
import {Sparkles,Minus,ArrowUpRight} from 'lucide-react';
import {LanternConversation} from './LanternConversation';
import {useLanternChatSession} from './LanternChatSession';
import type {TerminalCoachContext} from '../terminal-coach';
import type {Coaching} from '../review-model';
import type {Workspace} from '../workspace';
import type {Paper} from '../paper';
import './terminal-lantern.css';
export function TerminalLantern({w,paper,signedIn,onSave,context,onOpenLantern}:{w:Workspace;paper?:Paper;signedIn:boolean;onSave:(value:Coaching|undefined,expected:Coaching|undefined,expectedMemory?:string)=>Promise<void>;context:TerminalCoachContext;onOpenLantern:()=>void}){
  const [open,setOpen]=useState(false);
  const launcher=useRef<HTMLButtonElement>(null),close=useRef<HTMLButtonElement>(null);
  const {busy}=useLanternChatSession();
  useEffect(()=>{if(open)close.current?.focus();},[open]);
  const collapse=()=>{setOpen(false);requestAnimationFrame(()=>launcher.current?.focus());};
  return <aside className="terminal-lantern" aria-label="Terminal coaching assistant" onKeyDown={e=>{if(open&&e.key==='Escape'){e.stopPropagation();collapse();}}}>
    {open?<section className="terminal-lantern-panel" aria-label="Mini Lantern">
      <header className="terminal-lantern-heading"><span><Sparkles size={15}/> Trading companion</span><div><button type="button" title="Open full Lantern" aria-label="Open full Lantern" onClick={onOpenLantern}><ArrowUpRight size={17}/></button><button ref={close} type="button" title="Minimize Lantern" aria-label="Minimize Lantern" onClick={collapse}><Minus size={18}/></button></div></header>
      <div className="terminal-lantern-context">{context.market} · Paper trading · {context.openPositions} open {context.openPositions===1?'position':'positions'}</div>
      <LanternConversation w={w} paper={paper} signedIn={signedIn} onSave={onSave} terminal={context} />
    </section>:<button ref={launcher} type="button" className="terminal-lantern-launch" aria-label="Open mini Lantern" onClick={()=>setOpen(true)}><Sparkles size={17}/><span>Lantern</span>{busy&&<span className="terminal-lantern-busy" role="status">Thinking…</span>}</button>}
  </aside>;
}
