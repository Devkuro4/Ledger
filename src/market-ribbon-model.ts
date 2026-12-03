export type SpotStats={open?:number;high?:number;low?:number;volume?:number;bid?:number;ask?:number};
export function spotStats(raw:Record<string,unknown>):SpotStats {
 const result:SpotStats={};
 for(const [key,field] of [['open','open_24h'],['high','high_24h'],['low','low_24h'],['volume','volume_24h'],['bid','best_bid'],['ask','best_ask']] as const){const value=raw[field];if(typeof value!=='number'&&typeof value!=='string')continue;if(typeof value==='string'&&!value.trim())continue;const n=Number(value);if(Number.isFinite(n)&&(key==='volume'?n>=0:n>0))result[key]=n;}
 if(result.high!==undefined&&result.low!==undefined&&result.high<result.low){delete result.high;delete result.low;}
 if(result.bid!==undefined&&result.ask!==undefined&&result.ask<result.bid){delete result.bid;delete result.ask;}
 return result;
}
export function spotChange(price:number,open?:number){return open!==undefined&&open>0&&Number.isFinite(price)?(price/open-1)*100:null;}
export function spotSpread(bid?:number,ask?:number){return bid!==undefined&&ask!==undefined&&bid>0&&ask>=bid?100*(ask-bid)/((bid+ask)/2):null;}
export function filterMarkets<T extends {id:string;name:string;symbol:string}>(markets:T[],search:string,favorites:string[],onlyFavorites:boolean){const q=search.trim().toLowerCase();return markets.filter(m=>(!onlyFavorites||favorites.includes(m.id))&&`${m.id} ${m.name} ${m.symbol}`.toLowerCase().includes(q));}
