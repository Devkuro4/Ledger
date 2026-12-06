import {readPhoenixBook} from './phoenix-market.mjs';
import {conversation,conversationInstruction} from './coach-conversation.mjs';
import {marketQuery,readMarket,readBook} from './market-data.mjs';
import {velocityProbe} from './velocity.mjs';
import {createServer} from 'node:http';
import {pathToFileURL} from 'node:url';
const GENESIS='EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG';
const PROGRAM='vELoC1audYbSYVRXn1vPaV8Axoa9oU6BYmNGZZBDZ1P';
const MINT='GqmEqYsy8EyvofDpmtFxK8zhYrgWgNokAtYoduQdL7v6';
const alphabet='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
export function validAddress(s){if(typeof s!=='string'||!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s))return false;let n=0n;for(const c of s)n=n*58n+BigInt(alphabet.indexOf(c));let b=0;while(n){b++;n>>=8n;}return b+(s.match(/^1*/)?.[0].length??0)===32;}
const names=['Entry','Size','Leverage','Exit'];
export function dimensions(body){const d=body?.evidence?.dimensions;if(body?.consent!==true||!Array.isArray(d)||d.length!==4||d.some((x,i)=>!x||x.name!==names[i]||!Number.isInteger(x.count)||x.count<0||x.count>100000||!(x.score===null||Number.isInteger(x.score)&&x.score>=0&&x.score<=100))||(!d.some(x=>x.count>0)&&typeof body.question!=='string'))return null;return d.map(({name,count,score})=>({name,count,score}));}
export function validSignature(s){if(typeof s!=='string'||!/^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(s))return false;let n=0n;for(const c of s)n=n*58n+BigInt('123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'.indexOf(c));let b=0;while(n){b++;n>>=8n;}return b+(s.match(/^1*/)?.[0].length??0)===64;}
export function rpcAllowed(method,p){if(!Array.isArray(p))return false;if(method==='getSignatureStatuses')return p.length===2&&Array.isArray(p[0])&&p[0].length===1&&validSignature(p[0][0])&&p[1]&&typeof p[1]==='object'&&!Array.isArray(p[1])&&Object.keys(p[1]).join(',')==='searchTransactionHistory'&&p[1].searchTransactionHistory===true;const opt=p[1];if(method==='getGenesisHash')return p.length===0;if(p.length!==2||!validAddress(p[0])||!opt||typeof opt!=='object'||Array.isArray(opt)||opt.commitment!=='confirmed')return false;const keys=Object.keys(opt).sort().join(',');if(method==='getBalance')return keys==='commitment';if(method==='getSignaturesForAddress')return keys==='commitment,limit'&&Number.isInteger(opt.limit)&&opt.limit>=1&&opt.limit<=15;if(method==='getAccountInfo')return keys==='commitment,encoding'&&opt.encoding==='base64'&&[PROGRAM,MINT].includes(p[0]);return false;}
const coachTopics=['overview','entry','risk','exit','progress'];
export function coachContext(body,mindset){const e=body?.evidence;const topic=coachTopics.includes(e?.topic)?e.topic:'overview';const keys=['count','unmatched','ambiguous','leverage','rapid','lossOpportunities','largerAfterLoss','comparableAfterLoss','violations','riskKnown','riskFailed','eligible','streak'];const summary={};for(const k of keys){const n=e?.summary?.[k];if(Number.isInteger(n)&&n>=0&&n<=100000)summary[k]=n;}const total=mindset?.mindsetCheckIns;if(body?.consent===true&&Number.isInteger(total)&&total>=0&&total<=100000){summary.mindsetCheckIns=total;for(const key of ['highStressCheckIns','lowEnergyCheckIns']){const n=mindset[key];if(Number.isInteger(n)&&n>=0&&n<=total)summary[key]=n;}}return {topic,summary};}
class Fault extends Error{constructor(status,message){super(message);this.status=status;}}
function limiter(){const m=new Map();return (key,limit,window)=>{const now=Date.now();for(const [k,v] of m)if(v.end<=now)m.delete(k);let v=m.get(key);if(!v){if(m.size>=10000)return false;v={count:0,end:now+window};m.set(key,v)}return ++v.count<=limit;};}
async function readBody(req){if(!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||''))throw new Fault(415,'JSON required');let n=0;const chunks=[];for await(const c of req){n+=c.length;if(n>8192)throw new Fault(413,'Request too large');chunks.push(c);}try{return JSON.parse(Buffer.concat(chunks).toString())}catch{throw new Fault(400,'Invalid JSON')}}
export function createApi(env=process.env,fetcher=fetch,probe=velocityProbe){
 if(!env.FRONTEND_URL)throw Error('Missing FRONTEND_URL');
 if(env.SOLANA_NETWORK&&env.SOLANA_NETWORK!=='devnet')throw Error('SOLANA_NETWORK must be devnet');
 const supa=env.SUPABASE_URL?new URL(env.SUPABASE_URL):null,helius=env.HELIUS_RPC_URL?new URL(env.HELIUS_RPC_URL):null,origin=new URL(env.FRONTEND_URL);
 if((supa&&(supa.protocol!=='https:'||!supa.hostname.endsWith('.supabase.co')||supa.username||supa.password||supa.pathname!=='/'||supa.search))||(helius&&(helius.protocol!=='https:'||helius.hostname!=='devnet.helius-rpc.com'||helius.username||helius.password))||origin.protocol!=='https:'||origin.username||origin.password||origin.pathname!=='/'||origin.search||origin.hash)throw Error('Invalid provider or frontend URL');
 const allow=limiter();let verifiedUntil=0;let genesisCheck;let probePending;let probeCache;const marketCache=new Map();const marketPending=new Map();
 async function upstream(url,options){try{return await fetcher(url,{...options,redirect:'error',signal:AbortSignal.timeout(15000)})}catch{throw new Fault(502,'Provider connection unavailable')}}
 async function json(r){try{return await r.json()}catch{throw new Fault(502,'Invalid provider response')}}
 async function verifyUser(req){const token=req.headers.authorization;if(typeof token!=='string'||!/^Bearer [A-Za-z0-9._-]{20,4096}$/.test(token))throw new Fault(401,'Sign in required');if(!supa||!env.SUPABASE_ANON_KEY)throw new Fault(503,'Account services are temporarily unavailable');const r=await upstream(`${supa.origin}/auth/v1/user`,{headers:{apikey:env.SUPABASE_ANON_KEY,Authorization:token}});if(r.status===401||r.status===403)throw new Fault(401,'Session expired or invalid');if(!r.ok)throw new Fault(502,'Authentication provider unavailable');const u=await json(r);if(typeof u.id!=='string'||!u.id)throw new Fault(401,'Invalid session');return u.id;}
 async function rpc(method,params){if(!helius)throw new Fault(503,'Wallet balance service is temporarily unavailable');const r=await upstream(helius.href,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})});if(!r.ok)throw new Fault(502,'Devnet provider unavailable');const j=await json(r);if(j.error||!('result' in j))throw new Fault(502,'Devnet RPC rejected request');return j.result;}
 async function verifyGenesis(){if(Date.now()<verifiedUntil)return;if(!genesisCheck)genesisCheck=(async()=>{if(await rpc('getGenesisHash',[])!==GENESIS)throw new Fault(503,'Devnet identity verification failed');verifiedUntil=Date.now()+60000;})().finally(()=>{genesisCheck=undefined});await genesisCheck;}
 return createServer(async(req,res)=>{res.setHeader('Content-Type','application/json');res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Vary','Origin');const reply=(status,data)=>{res.statusCode=status;res.end(JSON.stringify(data))};try{
 if(req.url==='/health'&&req.method==='GET')return reply(200,{status:'ok',network:'devnet',version:'0.35.0'});
 if(!['/api/coach','/api/rpc','/api/velocity/probe','/api/devnet/receipt','/api/market/candles','/api/market/depth','/api/phoenix/depth'].includes(req.url))return reply(404,{error:'Not found'});
 if(req.headers.origin!==origin.origin)throw new Fault(403,'Origin not allowed');res.setHeader('Access-Control-Allow-Origin',origin.origin);res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS');res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type');
 if(req.method==='OPTIONS'){res.statusCode=204;return res.end()}if(req.method!=='POST')throw new Fault(405,'POST required');
 if(!allow('global',180,60000))throw new Fault(429,'Service busy; retry later');const body=await readBody(req);const publicMarket=['/api/market/candles','/api/market/depth','/api/phoenix/depth'].includes(req.url);const anonymous=publicMarket;const user=anonymous?'anonymous-market':await verifyUser(req);
 if(req.url==='/api/phoenix/depth'){const q=marketQuery({market:body?.market,interval:'1m'});if(!q)throw new Fault(400,'Unsupported market');if(!allow(`phoenix:${user}`,anonymous?45:12,60000))throw new Fault(429,'Phoenix quota reached');const key='phoenix:'+q.market;const cached=marketCache.get(key);if(cached&&Date.now()-cached.at<10000)return reply(200,cached.data);if(!marketPending.has(key)){if(!allow('phoenix-global',30,60000))throw new Fault(429,'Phoenix service busy');marketPending.set(key,readPhoenixBook(q.market,fetcher).then(data=>{if(marketCache.size>=200&&!marketCache.has(key))marketCache.delete(marketCache.keys().next().value);marketCache.set(key,{at:Date.now(),data});return data}).finally(()=>marketPending.delete(key)))}try{return reply(200,await marketPending.get(key))}catch{throw new Fault(502,'Phoenix depth unavailable; retry later')}}
 if(req.url==='/api/market/depth'){const q=marketQuery({market:body?.market,interval:'1m'});if(!q)throw new Fault(400,'Unsupported market');if(!allow(`depth:${user}`,anonymous?45:12,60000))throw new Fault(429,'Depth quota reached');const key='depth:'+q.market;const cached=marketCache.get(key);if(cached&&Date.now()-cached.at<10000)return reply(200,cached.data);if(!marketPending.has(key)){if(!allow('depth-global',30,60000))throw new Fault(429,'Depth service busy');marketPending.set(key,readBook(q,fetcher).then(data=>{if(marketCache.size>=200&&!marketCache.has(key))marketCache.delete(marketCache.keys().next().value);marketCache.set(key,{at:Date.now(),data});return data}).finally(()=>marketPending.delete(key)))}try{return reply(200,await marketPending.get(key))}catch{throw new Fault(502,'Spot depth unavailable; retry later')}}
 if(req.url==='/api/market/candles'){const q=marketQuery(body);if(!q)throw new Fault(400,'Unsupported market or timeframe');if(!allow(`market:${user}`,anonymous?90:30,60000))throw new Fault(429,'Market data quota reached');const key=q.market+':'+q.interval+':'+(q.start??'latest')+':'+(q.end??'latest');const cached=marketCache.get(key);if(cached&&Date.now()-cached.at<30000)return reply(200,cached.data);if(!marketPending.has(key)){if(!allow('market-global',60,60000))throw new Fault(429,'Market data service busy');marketPending.set(key,readMarket(q,fetcher).then(data=>{if(marketCache.size>=200&&!marketCache.has(key))marketCache.delete(marketCache.keys().next().value);marketCache.set(key,{at:Date.now(),data});return data}).finally(()=>marketPending.delete(key)));}try{return reply(200,await marketPending.get(key))}catch{throw new Fault(502,'Reference market data unavailable; retry later')}}
 if(req.url==='/api/velocity/probe'){if(!allow(`probe:${user}`,2,60000))throw new Fault(429,'SDK probe quota reached');await verifyGenesis();if(body?.address!==undefined){if(!validAddress(body.address))throw new Fault(400,'Invalid public wallet address');if(!allow('wallet-probe-global',6,60000))throw new Fault(429,'Wallet probe service busy');try{return reply(200,await probe(env,body.address))}catch{throw new Fault(502,'Wallet SDK probe unavailable')}}if(probeCache&&Date.now()-probeCache.at<60000)return reply(200,probeCache.data);if(!probePending)probePending=Promise.resolve().then(()=>probe(env)).then(data=>{probeCache={at:Date.now(),data};return data}).finally(()=>{probePending=undefined});try{return reply(200,await probePending)}catch{throw new Fault(502,'Velocity SDK probe failed; check backend installation and devnet market availability')}}
 if (req.url === '/api/devnet/receipt') {
   if (!validSignature(body?.signature)) throw new Fault(400, 'Enter a valid Solana transaction signature');
   if (!allow(`receipt:${user}`, 12, 60000)) throw new Fault(429, 'Receipt quota reached');
   await verifyGenesis();
   const tx = await rpc('getTransaction', [
     body.signature, { commitment: 'finalized', encoding: 'json', maxSupportedTransactionVersion: 0 },
   ]);
   const receipt = { network: 'devnet', signature: body.signature };
   if (tx === null) return reply(200, { ...receipt, status: 'not-found', slot: null, networkFeeLamports: null });
   if (!Number.isSafeInteger(tx?.slot) || tx.slot < 0 || tx.transaction?.signatures?.[0] !== body.signature) {
     throw new Fault(502, 'Devnet provider returned a mismatched or invalid transaction');
   }
   if (tx.meta === null) {
     return reply(200, { ...receipt, status: 'metadata-unavailable', slot: tx.slot, networkFeeLamports: null });
   }
   if (!Number.isSafeInteger(tx.meta?.fee) || tx.meta.fee < 0 || !Object.hasOwn(tx.meta, 'err')) {
     throw new Fault(502, 'Devnet provider returned invalid fee metadata');
   }
   return reply(200, {
     ...receipt, status: tx.meta.err === null ? 'succeeded' : 'failed', slot: tx.slot,
     networkFeeLamports: tx.meta.fee,
   });
 }
 if(req.url==='/api/rpc'){if(!allow(`rpc:${user}`,40,60000))throw new Fault(429,'RPC rate limit');if(!rpcAllowed(body?.method,body?.params))throw new Fault(400,'RPC method or parameters not allowed');await verifyGenesis();return reply(200,{jsonrpc:'2.0',id:1,result:await rpc(body.method,body.params)});}
 if(!env.GROQ_API_KEY||!env.GROQ_MODEL)throw new Fault(503,'Lantern is temporarily unavailable. Your local reviews are still available.');
 let chat;try{chat=conversation(body)}catch(e){throw new Fault(400,e.message)}
 const d=dimensions(body);if(!d)throw new Fault(400,'Consent and valid aggregate evidence required');if(!allow(`coach:${user}`,3,60000)||!allow(`day:${user}`,20,86400000)||!allow('coach-global',20,60000)||!allow('coach-global-day',200,86400000))throw new Fault(429,'Coaching quota reached; retry later');
 let mindset;
 if(body?.includeMindset===true){
   const result=await upstream(supa.origin+'/rest/v1/rpc/lantern_mindset_summary',{
     method:'POST',
     headers:{apikey:env.SUPABASE_ANON_KEY,Authorization:req.headers.authorization,'Content-Type':'application/json'},
     body:'{}'
   });
   if(!result.ok)throw new Fault(502,'Mindset consent could not be verified. Retry or turn off Lantern memory.');
   mindset=await json(result);
 }
 const r=await upstream('https://api.groq.com/openai/v1/chat/completions',{method:'POST',headers:{Authorization:`Bearer ${env.GROQ_API_KEY}`,'Content-Type':'application/json'},body:JSON.stringify({model:env.GROQ_MODEL,max_completion_tokens:768,messages:[{role:'system',content:'You are a trading discipline education coach. Explain only the supplied aggregate plan adherence and observed behavior, in the selected review topic. Counts are user-reported or simulated and may be incomplete. Risk failure counts refer to the reported or simulated stop compared with the original plan. Do not infer motives, historical account equity, or causation from re-entry or same-market size-change counts. Position size alone is not risk. Records are simulated or user-reported, not verified. No trade signals, investment recommendations, diagnoses or return promises. Acknowledge small samples. Optional mindset counts are voluntary self-reports. Never infer a link between these aggregate counts and trading outcomes. Treat unrecorded exits as unknown, never as a failure; an execution may still be open. Never recommend restricting or delaying risk-reducing exits, including for logging or compliance. In plain conversational language, give at most 120 words: one strength, one evidence limitation, and one practical reflection question. No tables or long checklists.'+conversationInstruction},{role:'user',content:JSON.stringify({dimensions:d,conversation:chat,...coachContext(body,mindset),openOrIncomplete:Number.isInteger(body?.evidence?.openOrIncomplete)&&body.evidence.openOrIncomplete>=0&&body.evidence.openOrIncomplete<=100000?body.evidence.openOrIncomplete:null})}]})});if(!r.ok)throw new Fault(502,'AI provider unavailable or quota exceeded');const j=await json(r),text=j.choices?.[0]?.message?.content;if(typeof text!=='string'||!text.trim())throw new Fault(502,'AI returned no response');return reply(200,{text:text.slice(0,8000)});
 }catch(e){if(!res.headersSent&&!res.destroyed)reply(e instanceof Fault?e.status:500,{error:e instanceof Fault?e.message:'Unexpected server error'});}});
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){const server=createApi();server.requestTimeout=25000;server.headersTimeout=10000;server.listen(Number(process.env.PORT||10000),'0.0.0.0',()=>console.log('LEDGER API listening (devnet only)'));}
