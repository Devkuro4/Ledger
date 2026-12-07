import {useEffect,useState} from 'react';
import {products,parseTicker,mergeQuote,freshQuote} from './valuation';
import type {Quotes,Quote} from './valuation';
import {apiPost} from './api';
// A single shared feed avoids separate subscriptions on every page. The public
// Coinbase snapshot endpoint is a fallback, not a source of synthetic ticks.
type Feed={quotes:Quotes;now:number;status:string};
let state:Feed={quotes:{},now:Date.now(),status:'Connecting'};
const subscribers=new Set<(next:Feed)=>void>();
let stopFeed:(()=>void)|null=null;
function publish(next:Feed){state=next;for(const fn of subscribers)fn(next);}
function startFeed(){
 let stopped=false,ws:WebSocket|null=null,retry:number|undefined,watch:number|undefined,poll:number|undefined,delay=1000,last=0,pending=false;
 let buffer:Quotes={};let socketStatus='Connecting';
 function accept(market:string,quote:Quote){if(!buffer[market]||quote.time>=buffer[market].time)buffer={...buffer,[market]:mergeQuote(buffer[market],quote)};}
 function connect(){
  if(stopped)return;socketStatus='Connecting';last=Date.now();
  try{ws=new WebSocket('wss://ws-feed.exchange.coinbase.com');}catch{retry=window.setTimeout(connect,delay);delay=Math.min(delay*2,30000);return;}
  const socket=ws;
  socket.onopen=()=>{if(stopped)return;socket.send(JSON.stringify({type:'subscribe',product_ids:Object.values(products),channels:['ticker','heartbeat']}));socketStatus='Connected';};
  socket.onmessage=e=>{if(stopped)return;last=Date.now();try{const raw=JSON.parse(e.data);if(raw.type==='error'){socket.close();return;}const t=parseTicker(raw);if(t){accept(t.market,t.quote);delay=1000;}}catch{}};
  socket.onerror=()=>socket.close();socket.onclose=()=>{if(stopped)return;socketStatus='Reconnecting';retry=window.setTimeout(connect,delay);delay=Math.min(delay*2,30000);};
 }
 async function fallback(){
  if(stopped||pending)return;const now=Date.now(),markets=Object.keys(products).filter(m=>!freshQuote(buffer[m],now));if(!markets.length)return;
  pending=true;try{await Promise.all(markets.map(async market=>{try{const r=await apiPost('/api/market/candles',{market,interval:'1m'});const price=Number(r?.ticker?.price),time=Date.parse(r?.ticker?.time);if(!stopped&&r?.market===market&&Number.isFinite(price)&&price>0&&Number.isFinite(time)&&freshQuote({price,time},Date.now()))accept(market,{price,time});}catch{}}));}finally{pending=false;}
 }
 connect();void fallback();poll=window.setInterval(()=>void fallback(),15000);
 watch=window.setInterval(()=>{const now=Date.now();const any=Object.values(buffer).some(q=>freshQuote(q,now));publish({quotes:buffer,now,status:socketStatus==='Connected'&&any?'Connected':any?'Reference snapshots':socketStatus});if(ws&&now-last>30000&&ws.readyState<2)ws.close();},1000);
 return ()=>{stopped=true;window.clearInterval(watch);window.clearInterval(poll);window.clearTimeout(retry);ws?.close();};
}
export function useLivePrices(){const [feed,F]=useState(state);useEffect(()=>{subscribers.add(F);if(!stopFeed)stopFeed=startFeed();F(state);return()=>{subscribers.delete(F);if(!subscribers.size&&stopFeed){stopFeed();stopFeed=null;state={quotes:{},now:Date.now(),status:'Connecting'};}};},[]);return feed;}
