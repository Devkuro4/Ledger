import type {Quote} from './valuation.ts';
export type LiveCandle={time:number;open:number;high:number;low:number;close:number;volume:number};
const seconds:Record<string,number>={'1m':60,'5m':300,'15m':900,'1h':3600,'6h':21600,'1D':86400};
// Only use observed trades; missing intervals remain gaps, and no volume is invented.
export function applyLiveCandle(rows:LiveCandle[],quote:Quote,interval:string):LiveCandle[]{
 const period=seconds[interval];if(!period||!Number.isFinite(quote.time)||!Number.isFinite(quote.price)||quote.price<=0 )return rows;
 const time=Math.floor(quote.time/1000/period)*period,last=rows.at(-1);
 if(!last)return [{time,open:quote.price,high:quote.price,low:quote.price,close:quote.price,volume:0}];
 if(time<last.time)return rows;
 if(time===last.time){if(last.close===quote.price)return rows;return [...rows.slice(0,-1),{...last,close:quote.price,high:Math.max(last.high,quote.price),low:Math.min(last.low,quote.price)}];}
 return [...rows,{time,open:quote.price,high:quote.price,low:quote.price,close:quote.price,volume:0}].slice(-120);
}
