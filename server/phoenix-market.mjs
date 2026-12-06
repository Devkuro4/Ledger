import {normalizeBook} from './market-data.mjs';
const symbols={'SOL-PERP':'SOL','BTC-PERP':'BTC','ETH-PERP':'ETH'};
export async function readPhoenixBook(market,fetcher=fetch){
 if(!Object.hasOwn(symbols,market))throw Error('Unsupported Phoenix market');
 const symbol=symbols[market];
 const response=await fetcher(`https://perp-api.phoenix.trade/v1/view/orderbook/${symbol}`,{headers:{Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(12000)});
 if(!response.ok)throw Error('Phoenix reference depth unavailable');
 const raw=await response.json();
 if(!raw||![symbol,market].includes(raw.symbol)||!Number.isSafeInteger(raw.slot)||raw.slot<0)throw Error('Invalid Phoenix snapshot');
 for(const side of [raw.bids,raw.asks])if(!Array.isArray(side)||side.some(row=>!Array.isArray(row)||row.length!==2||!row.every(n=>typeof n==='number'&&Number.isFinite(n)&&n>0)))throw Error('Invalid Phoenix depth');
 return {...normalizeBook(raw),market,source:'Phoenix perpetuals L2',slot:raw.slot,observedAt:new Date().toISOString()};
}
