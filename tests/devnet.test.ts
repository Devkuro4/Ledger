import {test} from 'node:test';import assert from 'node:assert/strict';import {preflight,GENESIS,PROGRAM} from '../src/devnet.ts';import {rpc} from '../src/solana.ts';
const mock=(genesis=GENESIS,executable=true)=>async(url:unknown,init?:RequestInit)=>{assert.equal(url,'https://api.devnet.solana.com');const {method,params}=JSON.parse(String(init?.body));return new Response(JSON.stringify({result:method==='getGenesisHash'?genesis:method==='getAccountInfo'?{value:params[0]===PROGRAM?{executable,owner:'loader'}:{executable:false,owner:'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'}}:{value:1000000000}}))};
test('devnet preflight verifies accounts',async()=>{const r=await preflight('11111111111111111111111111111111',mock() as typeof fetch);assert.equal(r.readyForSdkProbe,true);assert.equal(r.lamports,1e9)});
test('wrong cluster fails closed',async()=>assert.rejects(preflight(undefined,mock('wrong') as typeof fetch),/genesis/));
test('nonexecutable deployment fails readiness',async()=>assert.equal((await preflight(undefined,mock(GENESIS,false) as typeof fetch)).readyForSdkProbe,false));
test('runtime mainnet rejected before fetch',async()=>assert.rejects(rpc('mainnet-beta' as never,'getBalance',[],mock() as typeof fetch),/Only devnet/));

test('uses full canonical devnet genesis hash',()=>assert.equal(GENESIS,'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG'));
