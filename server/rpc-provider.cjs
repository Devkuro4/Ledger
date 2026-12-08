'use strict';
const GENESIS = 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG';
function endpoint(raw, protocol) {
  let url;
  try { url = new URL(raw); } catch { throw Error('Invalid configured RPC endpoint'); }
  if (url.protocol !== protocol || url.username || url.password || url.hash) throw Error('Invalid configured RPC endpoint');
  return url.href;
}
function rpcConfig(env = process.env) {
  if (env.SOLANA_NETWORK && env.SOLANA_NETWORK !== 'devnet') throw Error('Only Devnet is enabled');
  const provider = env.RPC_PROVIDER || (env.ORBITFLARE_RPC_URL ? 'orbitflare' : env.HELIUS_RPC_URL ? 'helius' : 'public');
  if (!['orbitflare', 'helius', 'public'].includes(provider)) throw Error('Unknown RPC provider');
  const raw = provider === 'orbitflare' ? env.ORBITFLARE_RPC_URL : provider === 'helius' ? env.HELIUS_RPC_URL : 'https://api.devnet.solana.com';
  if (!raw) throw Error('Selected RPC provider is not configured');
  const url = endpoint(raw, 'https:');
  const ws = provider === 'orbitflare' && env.ORBITFLARE_WS_URL ? endpoint(env.ORBITFLARE_WS_URL, 'wss:') : undefined;
  return { provider, url, ws };
}
async function call(config, method, params, fetcher) {
  try {
    const res = await fetcher(config.url, {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({jsonrpc:'2.0',id:1,method,params}),signal:AbortSignal.timeout(12000),redirect:'error'});
    if (!res.ok) throw Error();
    const data = await res.json();
    if (data.error || !Object.hasOwn(data,'result')) throw Error();
    return data.result;
  } catch { throw Error('Devnet RPC request failed'); }
}
async function verifiedRpc(config, method, params, fetcher = fetch) {
  const genesis = await call(config,'getGenesisHash',[],fetcher);
  if (genesis !== GENESIS) throw Error('Devnet genesis mismatch');
  return method === 'getGenesisHash' ? genesis : call(config,method,params,fetcher);
}
module.exports={rpcConfig,verifiedRpc,GENESIS};
