export type ChatPlan = Partial<Record<'market'|'entryMin'|'entryMax'|'stop'|'target'|'size'|'leverage'|'riskLimit'|'rationale',string>> & {side?:'long'|'short'};
/** Extract explicit absolute values only; never invent trade levels. */
export function chatPlan(text:string):ChatPlan|null {
 const result:ChatPlan={};
 const side=text.match(/\b(long|short)\b/i); if(side)result.side=side[1].toLowerCase() as 'long'|'short';
 const market=text.match(/\b([A-Z0-9]{2,12}-PERP)\b/i)??text.match(/\b(?:long|short)\s+(BTC|ETH|SOL)\b/i); if(market)result.market=market[1].toUpperCase().replace(/-PERP$/,'')+'-PERP';
 const read=(pattern:string)=>{const m=text.match(new RegExp('\\b(?:'+pattern+')\\s*(?:price\\s*)?(?:to\\s+|at\\s+|of\\s+|[:=]\\s*)?\\$?([0-9]+(?:,[0-9]{3})*(?:\\.[0-9]+)?)(?![0-9]|[.,][0-9])','i'));if(!m||/^\s*%/.test(text.slice((m.index??0)+m[0].length)))return undefined;const n=Number(m[1].replace(/,/g,''));return Number.isFinite(n)&&n>0?String(n):undefined;};
 const entry=read('entry|enter|at');if(entry)result.entryMin=result.entryMax=entry;
 for(const [key,pattern] of [['stop','stop loss|stop-loss|stop|sl'],['target','take profit|take-profit|target|tp'],['size','size|quantity'],['leverage','leverage'],['riskLimit','risk limit|maximum loss|risk']] as const){const value=read(pattern);if(value)result[key]=value;}
 if(!result.entryMin&&!result.stop&&!result.target&&!result.size&&!result.leverage&&!result.riskLimit)return null;
 return result;
}
