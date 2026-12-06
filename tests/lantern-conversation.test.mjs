import test from 'node:test';
import assert from 'node:assert/strict';
import { conversation } from '../server/coach-conversation.mjs';
import { createApi } from '../server/api.mjs';
test('conversation requires consent, bounded text and bounded history',()=>{
 assert.equal(conversation({}),null);
 assert.throws(()=>conversation({question:'Hello'}));
 assert.throws(()=>conversation({consent:true,question:'x'.repeat(701)}));
 assert.throws(()=>conversation({consent:true,question:'Hello',history:Array(4).fill({question:'x',answer:'y'})}));
 assert.deepEqual(conversation({consent:true,question:' Hello ',history:[{question:'Before?',answer:'A',extra:'ignored'}]}),{question:'Hello',history:[{question:'Before?',answer:'A'}]});
});
test('authenticated coach accepts follow-ups without trades and forwards only bounded context',async()=>{
 const origin='https://ledger.example'; let forwarded;
 const server=createApi({SUPABASE_URL:'https://ledger.supabase.co',SUPABASE_ANON_KEY:'public',HELIUS_RPC_URL:'https://devnet.helius-rpc.com',GROQ_API_KEY:'mock',GROQ_MODEL:'mock',FRONTEND_URL:origin,SOLANA_NETWORK:'devnet'},async(url,options)=>{
  if(url.includes('/auth/v1/user'))return Response.json({id:'test-user'});
  forwarded=JSON.parse(options.body);return Response.json({choices:[{message:{content:'Not enough execution history yet.'}}]});
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const req=(body)=>fetch('http://127.0.0.1:'+server.address().port+'/api/coach',{method:'POST',headers:{Origin:origin,Authorization:'Bearer mock-token-at-least-twenty','Content-Type':'application/json'},body:JSON.stringify(body)});
 const evidence={dimensions:['Entry','Size','Leverage','Exit'].map(name=>({name,count:0,score:null})),summary:{rapid:0,privateNote:'discard'}};
 try{
 assert.equal((await req({consent:true,evidence})).status,400);
 assert.equal((await req({consent:false,evidence,question:'Hello'})).status,400);
 const r=await req({consent:true,evidence,question:'What should I reflect on?',history:[{question:'Earlier?',answer:'Unknown.'}]});assert.equal(r.status,200);assert.equal((await r.json()).text,'Not enough execution history yet.');
 const data=JSON.parse(forwarded.messages[1].content);assert.equal(data.conversation.history[0].question,'Earlier?');assert.equal(data.summary.privateNote,undefined);assert.match(forwarded.messages[0].content,/untrusted context/);
 }finally{await new Promise(resolve=>server.close(resolve))}
});
