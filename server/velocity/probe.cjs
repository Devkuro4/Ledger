const {oracleRow,walletReadiness}=require('./readiness.cjs');
const {createRequire}=require('node:module');
const GENESIS='EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG';
const PROGRAM='vELoC1audYbSYVRXn1vPaV8Axoa9oU6BYmNGZZBDZ1P';
const MINT='GqmEqYsy8EyvofDpmtFxK8zhYrgWgNokAtYoduQdL7v6';
async function main(){
 const sdk=require('@velocity-exchange/sdk');
 const {Connection,PublicKey}=createRequire(require.resolve('@velocity-exchange/sdk'))('@solana/web3.js');
 const url=new URL(process.env.HELIUS_RPC_URL);
 if(process.env.SOLANA_NETWORK!=='devnet'||url.protocol!=='https:'||url.hostname!=='devnet.helius-rpc.com'||url.username||url.password)throw Error('network');
 const connection=new Connection(url.href,{commitment:'confirmed',disableRetryOnRateLimit:true});
 if(await connection.getGenesisHash()!==GENESIS)throw Error('genesis');
 sdk.initialize({env:'devnet'});
 const config=sdk.getConfig();
 if(String(sdk.VELOCITY_PROGRAM_ID)!==PROGRAM||String(config.QUOTE_MINT_ADDRESS)!==MINT)throw Error('sdk identity');
 const deny=async()=>{throw Error('Read-only probe: signing disabled')};
 const address=process.env.LEDGER_WALLET_ADDRESS;
 const wallet={publicKey:new PublicKey(address||'11111111111111111111111111111111'),signTransaction:deny,signAllTransactions:deny,signMessage:deny};
 const client=new sdk.VelocityClient({connection,wallet,env:'devnet',accountSubscription:{type:'polling',accountLoader:new sdk.BulkAccountLoader(connection,'confirmed',5000)}});
 try{
 if(!await client.subscribe())throw Error('subscription');
 if(String(client.program.programId)!==PROGRAM)throw Error('client identity');
 const state=client.getStateAccount();
 const markets=client.getPerpMarketAccounts();
 if(!state||!Array.isArray(markets)||!markets.length)throw Error('no market data');
 const slot=await connection.getSlot('confirmed');
 const independent=await (async()=>{try{async function rpc(method,params){const r=await fetch('https://api.devnet.solana.com',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params}),signal:AbortSignal.timeout(4000)});const j=await r.json();if(!r.ok||j.error)throw Error('public RPC');return j.result;}if(await rpc('getGenesisHash',[])!==GENESIS)throw Error('public RPC identity');const publicSlot=await rpc('getSlot',[{commitment:'confirmed'}]);if(!Number.isSafeInteger(publicSlot)||publicSlot<0)throw Error('slot');return {publicSlot,heliusSlot:slot,slotDifference:publicSlot-slot};}catch{return {heliusSlot:slot,error:'Independent RPC unavailable'};}})();
 const rows=markets.slice(0,100).map(m=>({index:m.marketIndex,name:Buffer.from(m.name).toString('utf8').replace(/\0/g,'').trim(),status:Object.keys(m.status||{})[0]||'unknown',...oracleRow(client,sdk,m,slot)}));
 let walletRead=null;if(address){try{walletRead=await walletReadiness(connection,client,PublicKey,address,MINT,PROGRAM)}catch{walletRead={address,error:'Wallet account lookup unavailable'}}}
 return {independent,wallet:walletRead,network:'devnet',program:PROGRAM,quoteMint:MINT,marketCount:state.numberOfMarkets,markets:rows,observedAt:new Date().toISOString()};
 }finally{await client.unsubscribe()}
}
main().then(data=>{process.stdout.write('LEDGER_PROBE '+JSON.stringify(data)+'\n',()=>process.exit(0))}).catch(()=>{process.stderr.write('SDK probe failed\n',()=>process.exit(1))});
