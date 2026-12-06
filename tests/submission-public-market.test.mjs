import test from 'node:test';
import assert from 'node:assert/strict';
import {createApi} from '../server/api.mjs';
const env={SUPABASE_URL:'https://test.supabase.co',SUPABASE_ANON_KEY:'test',HELIUS_RPC_URL:'https://devnet.helius-rpc.com/?api-key=test',GROQ_API_KEY:'test',GROQ_MODEL:'test',FRONTEND_URL:'https://ledger-f8g6.onrender.com',SOLANA_NETWORK:'devnet'};
test('guest market preview serves public spot data but not private coaching or RPC',async()=>{
 const calls=[];const server=createApi(env,async url=>{calls.push(String(url));if(String(url).endsWith('/book?level=2'))return Response.json({bids:[[99,1]],asks:[[101,2]]});if(String(url).endsWith('/ticker'))return Response.json({price:'100',time:new Date().toISOString()});return Response.json([[60,99,101,100,100,2]])});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base=`http://127.0.0.1:${server.address().port}`;
 const post=(path,body,origin=env.FRONTEND_URL)=>fetch(base+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)});
 try{
 assert.equal((await post('/api/market/candles',{market:'SOL-PERP',interval:'1m'})).status,200);
 assert.equal((await post('/api/market/depth',{market:'SOL-PERP'})).status,200);
 assert.equal((await post('/api/market/depth',{market:'INVALID'})).status,400);
 assert.equal((await post('/api/market/depth',{market:'SOL-PERP'},'https://other.example')).status,403);
 assert.equal((await post('/api/coach',{})).status,401);
 assert.equal((await post('/api/rpc',{method:'getGenesisHash',params:[]})).status,401);
 assert.ok(calls.every(u=>u.startsWith('https://api.exchange.coinbase.com/')));
 }finally{await new Promise(r=>server.close(r))}
});

test('market service starts without unrelated credentials and still protects private routes',async()=>{
 const server=createApi({FRONTEND_URL:env.FRONTEND_URL},async()=>Response.json([[60,99,101,100,100,2]]));
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base=`http://127.0.0.1:${server.address().port}`;
 const post=(path,body)=>fetch(base+path,{method:'POST',headers:{Origin:env.FRONTEND_URL,'Content-Type':'application/json'},body:JSON.stringify(body)});
 try{assert.equal((await fetch(base+'/health')).status,200);assert.equal((await post('/api/market/candles',{market:'SOL-PERP',interval:'1m'})).status,200);assert.equal((await post('/api/coach',{})).status,401);assert.equal((await post('/api/rpc',{method:'getGenesisHash',params:[]})).status,401);}finally{await new Promise(r=>server.close(r))}
});
