import test from 'node:test';
import assert from 'node:assert/strict';
import {readPhoenixBook} from '../server/phoenix-market.mjs';
import {walletProvider} from '../src/solana.ts';
const fixture={symbol:'SOL',slot:100,bids:[[100,2],[99,4]],asks:[[101,3],[102,4]]};
test('Phoenix public book route, normalized cumulative depth and provenance',async()=>{const data=await readPhoenixBook('SOL-PERP',async(url,options)=>{assert.equal(url,'https://perp-api.phoenix.trade/v1/view/orderbook/SOL');assert.equal(options.redirect,'error');return Response.json(fixture)});assert.equal(data.source,'Phoenix perpetuals L2');assert.equal(data.slot,100);assert.equal(data.bids[1].total,6);assert.equal(data.asks[1].total,7)});
test('Phoenix rejects unsupported market, wrong symbol, malformed levels and crossed books',async()=>{await assert.rejects(()=>readPhoenixBook('http://evil.test'));for(const f of [{...fixture,symbol:'BTC'},{...fixture,bids:[[100,-2]]},{...fixture,asks:[[98,1]]}])await assert.rejects(()=>readPhoenixBook('SOL-PERP',async()=>Response.json(f)))});
test('wallet selection respects explicit provider identity',()=>{const p={isPhantom:true,connect:async()=>{}},s={isSolflare:true,connect:async()=>{}};assert.equal(walletProvider('phantom',{phantom:{solana:p},solflare:s}),p);assert.equal(walletProvider('solflare',{solana:s}),s);assert.equal(walletProvider('phantom',{solana:s}),undefined)});
