export type SnapshotFields = { broker:string; account:string; ticket:string; market:string; side:'long'|'short'; opened:string; closed:string; entry:string; exit:string; size:string; pnl:string; currency:string; leverage:string; stop:string; multiplier:string };
export const blankSnapshot: SnapshotFields = {broker:'',account:'',ticket:'',market:'',side:'long',opened:'',closed:'',entry:'',exit:'',size:'',pnl:'',currency:'',leverage:'',stop:'',multiplier:''};
export function snapshotRecord(f:SnapshotFields){
 const required=(s:string,label:string)=>{const v=s.trim();if(!v||v.length>100)throw Error('Enter '+label);return v};
 const number=(s:string,label:string,positive=true)=>{if(!s.trim()||!Number.isFinite(Number(s))||(positive&&Number(s)<=0))throw Error('Enter valid '+label);return Number(s)};
 const date=(s:string,label:string)=>{if(!s||!Number.isFinite(Date.parse(s)))throw Error('Enter '+label);return new Date(s).toISOString()};
 const broker=required(f.broker,'broker'), account=required(f.account,'account reference'), ticket=required(f.ticket,'trade ticket');
 if(account.includes(':')||ticket.includes(':'))throw Error('Account and ticket cannot contain colons');
 if(f.side!=='long'&&f.side!=='short')throw Error('Invalid direction');
 const openedAt=date(f.opened,'opening time'),closedAt=date(f.closed,'closing time');if(Date.parse(closedAt)<Date.parse(openedAt))throw Error('Close must be after open');
 return {source:'snapshot' as const,accountId:account,id:ticket,reference:'Screenshot / '+broker,market:required(f.market,'market').toUpperCase(),side:f.side,openedAt,closedAt,entry:number(f.entry,'entry'),exit:number(f.exit,'exit'),size:number(f.size,'size'),pnl:number(f.pnl,'realized P&L',false),currency:required(f.currency,'P&L currency').toUpperCase(),...(f.leverage.trim()?{leverage:number(f.leverage,'leverage')}:{}),...(f.stop.trim()?{reportedStop:number(f.stop,'original stop')}:{}),...(f.multiplier.trim()?{reportedMultiplier:number(f.multiplier,'instrument multiplier')}:{})};
}
