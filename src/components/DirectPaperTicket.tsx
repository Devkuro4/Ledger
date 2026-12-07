import React,{useState,useEffect} from 'react';
import {directPlan,directAssessment,suggestedDirectQuantity,type Paper} from '../paper';
import type {Rules,Side} from '../engine';
import type {TradeAction} from '../account-transactions';
import type {Quote} from '../valuation';
const money=(n:number)=>n.toLocaleString('en-US',{style:'currency',currency:'USD'});
const field='w-full border border-[var(--border-strong)] bg-[var(--bg)] px-2.5 py-2 text-xs font-mono';
export function DirectPaperTicket({book,rules,guardVersion,market,quote,lastObservedPrice,recovery,busy,onAction,initialSide='long'}:{initialSide?:Side;book:Paper;rules:Rules;guardVersion:number;market:string;quote:Quote|null;lastObservedPrice?:number;recovery:boolean;busy:boolean;onAction:(action:TradeAction)=>Promise<void>}){
 const [side,S]=useState<Side>(initialSide),[size,Q]=useState<string|null>(null),[leverage,L]=useState('1'),[stop,X]=useState(''),[target,T]=useState(''),[manual,M]=useState<string|null>(null),[ack,A]=useState('');
 useEffect(()=>{X('');T('');A('');},[market,side]);
 useEffect(()=>{M(null);},[market]);
 useEffect(()=>{Q(null);},[market]);
 const price=manual!==null?(manual.trim()?Number(manual):NaN):quote?.price??NaN;
 const reserved=book.positions.filter(p=>p.status==='open').reduce((sum,p)=>sum+p.entry*p.remaining/p.plan.leverage,0);
 const available=Math.max(0,book.equity-reserved);
 const suggested=suggestedDirectQuantity(book,price);
 const quantity=size??(suggested>0?String(suggested):'');
 const draft={id:'preview',market,side,price,size:Number(quantity),leverage:Number(leverage),stop:Number(stop),target:Number(target),at:new Date().toISOString()};
 let plan:ReturnType<typeof directPlan>|undefined;let problem='';try{plan=directPlan(draft)}catch(e){problem=e instanceof Error?e.message:'Invalid order';}
 const check=plan?directAssessment(book,rules,plan,draft.at):null;
 const warnings=check?[...check.violations,...check.unknown]:[];
 const warningKey=JSON.stringify([market,side,quantity,leverage,stop,target,manual,guardVersion,warnings]);
 const acknowledged=ack===warningKey;
 const margin=price*Number(quantity)/Number(leverage);
 const insufficient=Number.isFinite(margin)&&margin>book.equity-reserved;
 const reason=busy?'Processing your simulated order…':recovery?'New entries are paused in Eclipse.':!Number.isFinite(price)||price<=0?'Waiting for a fresh spot quote. Enter a manual simulation price if needed.':available<=0?'No available virtual funds. Manage virtual balance in Overview.':!plan?'Enter positive size and leverage; any stop or target must be on the correct side.':insufficient?'Insufficient virtual collateral. Change size or fund your paper account.':rules.mode==='strict'&&warnings.length?'Strict Guard blocks this order: '+warnings.join(' · ')+'. Adjust the order or your unlocked Guard settings.':rules.mode==='coach'&&warnings.length&&!acknowledged?'Review the warnings above. The order button explicitly acknowledges them.':'Ready to simulate your order.';
 function levels(){if(!Number.isFinite(price)||price<=0)return;X(String(Number((price*(side==='long'?.99:1.01)).toPrecision(9))));T(String(Number((price*(side==='long'?1.02:.98)).toPrecision(9))));}
 return <section className="space-y-3 text-xs" aria-label="Direct paper order">
 <div className="grid grid-cols-2 gap-2">{(['long','short'] as const).map(s=><button key={s} type="button" data-trade-side={s} aria-pressed={side===s} onClick={()=>S(s)} className={`terminal-side-button border py-2 font-medium ${side===s?'border-[var(--fg)] bg-[var(--bg-muted)]':'border-[var(--border)]'}`}>{s==='long'?'Long':'Short'}</button>)}</div>
 <p className="text-[var(--muted)]">Direct order · No prior commitment. Recorded as unplanned, not as an adherent trade.</p>
 <label className="block space-y-1">Simulated market fill<input className={field} type="number" min="0" step="any" value={manual??(quote?String(quote.price):'')} onChange={e=>M(e.target.value)} placeholder="Waiting for live quote"/></label>
 <button type="button" className="cx-pill" disabled={!quote} onClick={()=>M(null)}>Use live spot mark</button><p className="text-[var(--muted)]">{manual!==null?'Manual simulated price — not an exchange fill.':'Uses the latest fresh Coinbase spot reference.'}</p>
 {!quote&&lastObservedPrice!==undefined&&Number.isFinite(lastObservedPrice)&&lastObservedPrice>0&&<button type="button" className="cx-pill" onClick={()=>M(String(lastObservedPrice))}>Use last observed price for simulation · {lastObservedPrice}</button>}
 <p className="text-[var(--muted)]">Available virtual collateral: {money(available)}</p>
 <div className="grid grid-cols-2 gap-2"><label className="space-y-1">Quantity<input className={field} type="number" min="0" step="any" value={quantity} onChange={e=>Q(e.target.value)}/></label><label className="space-y-1">Leverage<input className={field} type="number" min="1" max="100" step="any" value={leverage} onChange={e=>L(e.target.value)}/></label><label className="space-y-1">Stop loss (optional)<input className={field} type="number" min="0" step="any" value={stop} onChange={e=>X(e.target.value)}/></label><label className="space-y-1">Take profit (optional)<input className={field} type="number" min="0" step="any" value={target} onChange={e=>T(e.target.value)}/></label></div>
 <button type="button" className="cx-pill" disabled={!Number.isFinite(price)||price<=0} onClick={levels}>Set example 1% stop / 2% target</button>
 {plan&&<dl className="terminal-ticket-estimates"><div><dt>Notional</dt><dd>{money(price*plan.size)}</dd></div><div><dt>Est. margin</dt><dd>{money(margin)}</dd></div><div><dt>Risk at stop</dt><dd>{plan.stop>0?money(Math.abs(price-plan.stop)*plan.size):'Unknown · no stop'}</dd></div></dl>}
 {warnings.length>0&&<p className="text-[var(--muted)]">Guard · {warnings.join(' · ')}</p>}
 {rules.mode==='coach'&&warnings.length>0&&<label className="flex gap-2 items-center"><input type="checkbox" checked={acknowledged} onChange={e=>A(e.target.checked?warningKey:'')}/> Acknowledge current warnings</label>}
 <button type="button" disabled={busy||recovery||!plan||insufficient} onClick={()=>{if(!plan)return;void onAction({type:'direct',...draft,id:crypto.randomUUID(),at:new Date().toISOString(),ack:acknowledged||(rules.mode==='coach'&&warnings.length>0),guardVersion,reviewedWarnings:warnings});}} data-trade-side={side} className="terminal-ticket-primary w-full py-2 bg-[var(--accent)] text-[var(--accent-fg)] font-medium disabled:opacity-40">{rules.mode==='strict'&&warnings.length?'Record blocked attempt':rules.mode==='coach'&&warnings.length>0&&!acknowledged?`Acknowledge & open paper ${side}`:`Open paper ${side}`}</button>
 <p role="status" className="text-[var(--muted)]">{reason}</p>{!plan&&problem&&<p className="text-[var(--muted)]">{problem}</p>}
 </section>;
}
