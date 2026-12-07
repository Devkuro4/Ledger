import React,{useState} from 'react';
import type {Paper} from '../paper';
import type {TradeAction} from '../account-transactions';
export function PaperBalanceControl({book,onAction}:{book:Paper;onAction:(action:TradeAction)=>Promise<void>}){
 const [amount,A]=useState(String(Math.max(0,Math.round(book.equity*100)/100))),[busy,B]=useState(false),[status,S]=useState('');
 const open=book.positions.some(p=>p.status==='open');
 async function save(){if(busy||open)return;B(true);S('');try{await onAction({type:'fund',id:crypto.randomUUID(),amount:Number(amount),at:new Date().toISOString()});S('Virtual balance updated. Trading history retained.')}catch(e){S(e instanceof Error?e.message:'Unable to update balance.');}finally{B(false);}}
 return <details className="text-xs space-y-2"><summary className="cursor-pointer">Manage virtual balance</summary><p className="text-[var(--muted)]">Free simulated USD. Changing this balance does not count as profit or clear your history.{open?' Close open positions before making changes.':''}</p><div className="flex flex-wrap gap-2">{[1000,5000,10000,50000].map(n=><button type="button" className="cx-pill" disabled={open||busy} key={n} onClick={()=>A(String(n))}>${n.toLocaleString()}</button>)}</div><label className="block">New virtual balance (USD)<input type="number" min="0" max="100000000" step="0.01" className="cx-input w-full" value={amount} onChange={e=>A(e.target.value)} disabled={open||busy}/></label><button type="button" className="cx-btn" disabled={open||busy||!amount.trim()||!Number.isFinite(Number(amount))||Number(amount)<0} onClick={()=>void save()}>{busy?'Updating…':'Set balance'}</button><p role="status">{status}</p></details>;
}
