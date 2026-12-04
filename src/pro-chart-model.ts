export type ChartPoint={time:number;price:number};
export type Drawing={kind:'trend'|'horizontal'|'fib'|'measure';a:ChartPoint;b:ChartPoint};
export function sma(values:number[],period:number):(number|null)[]{if(!Number.isInteger(period)||period<1)return values.map(()=>null);return values.map((_,i)=>i<period-1?null:values.slice(i-period+1,i+1).reduce((a,b)=>a+b,0)/period)}
export function ema(values:number[],period:number):(number|null)[]{const base=sma(values,period);let last:number|null=null;return values.map((v,i)=>{if(i<period-1||base[i]===null)return null;last=last===null?base[i]:v*2/(period+1)+last*(1-2/(period+1));return last})}
export function fib(a:number,b:number){return [0,.236,.382,.5,.618,.786,1].map(r=>({ratio:r,price:a+(b-a)*r}))}
export function change(a:number,b:number){return a>0&&Number.isFinite(a)&&Number.isFinite(b)?(b-a)/a*100:null}
export function sizing(entry:number,stop:number,target:number,quantity:number,leverage:number,side:'long'|'short'){if(![entry,stop,target,quantity,leverage].every(x=>Number.isFinite(x)&&x>0))return null;const d=side==='long'?1:-1,risk=(entry-stop)*d*quantity,reward=(target-entry)*d*quantity;if(risk<=0||reward<=0)return null;return {notional:entry*quantity,margin:entry*quantity/leverage,risk,reward,ratio:reward/risk}}

export function replayWindow(openedAt:string,closedAt:string,now=Date.now()){const a=Date.parse(openedAt)/1000,b=Date.parse(closedAt)/1000;if(!Number.isFinite(a)||!Number.isFinite(b)||a<=0||b<a||b>now/1000)return null;for(const [interval,seconds] of [['1m',60],['5m',300],['15m',900],['1h',3600],['6h',21600],['1D',86400]] as const){const start=Math.max(seconds,Math.floor(a/seconds)*seconds-5*seconds),end=Math.min(Math.floor(now/1000/seconds)*seconds,Math.ceil(b/seconds)*seconds+5*seconds);if(end>start&&end-start<=120*seconds&&start<=a&&end>=b)return {interval,seconds,start,end}}return null}

// Use a bounded entry window when the trade is open or too long to fit one chart.
export function replayChartWindow(openedAt: string, closedAt?: string, now = Date.now()) {
  const opened = Date.parse(openedAt) / 1000;
  if (!Number.isFinite(opened) || opened <= 0 || opened > now / 1000) return null;
  const entireTrade = closedAt ? replayWindow(openedAt, closedAt, now) : null;
  if (entireTrade) return { ...entireTrade, entryWindow: false };

  const seconds = 60;
  const entryBucket = Math.floor(opened / seconds) * seconds;
  const start = Math.max(seconds, entryBucket - 5 * seconds);
  const end = Math.min(Math.floor(now / 1000 / seconds) * seconds, entryBucket + 6 * seconds);
  return end > start ? { interval: '1m' as const, seconds, start, end, entryWindow: true } : null;
}
