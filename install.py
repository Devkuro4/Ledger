from pathlib import Path
import sys, shutil
root=Path(sys.argv[1] if len(sys.argv)>1 else '.').resolve()
here=Path(__file__).resolve().parent
changes={}
def load(p): return (root/p).read_text(encoding='utf-8')
def replace(s,a,b):
    if b and b in s: return s
    if s.count(a)!=1: raise SystemExit('Unexpected source; no changes applied. Missing or ambiguous: '+a[:90])
    return s.replace(a,b,1)
p='server.ts';s=load(p)
s=replace(s,"import { velocityProbe } from './server/velocity.mjs';","import { velocityProbe } from './server/velocity.mjs';\nimport rpcProvider from './server/rpc-provider.cjs';")
a=s.index("      const rpcUrl = process.env.HELIUS_RPC_URL || 'https://api.devnet.solana.com';") if 'const rpcUrl = process.env.HELIUS_RPC_URL' in s else -1
if a>=0:
    end=s.index('      return res.json({ jsonrpc:',a)
    s=s[:a]+"      const config = rpcProvider.rpcConfig(process.env);\n      const result = await rpcProvider.verifiedRpc(config, method, params);\n"+s[end:]
    s=replace(s,'return res.json({ jsonrpc: \'2.0\', id: 1, result: j.result });',"return res.json({ jsonrpc: '2.0', id: 1, result });")
s=replace(s,'if (!process.env.HELIUS_RPC_URL) {','if (rpcProvider.rpcConfig(process.env).provider === \'public\') {')
s=replace(s,'HELIUS_RPC_URL is not configured on this server. Solana Devnet RPC checks remain available.','Configure a private Devnet RPC provider on this server. Public Devnet checks remain available.')
changes[p]=s
p='server/velocity.mjs';s=load(p)
s=replace(s,"import {promisify} from 'node:util';","import {promisify} from 'node:util';\nimport rpcProvider from './rpc-provider.cjs';")
s=replace(s,' const {stdout}=await run(process.execPath,',' const config=rpcProvider.rpcConfig(env);\n const {stdout}=await run(process.execPath,')
s=replace(s,"HELIUS_RPC_URL:env.HELIUS_RPC_URL,SOLANA_NETWORK:'devnet'","LEDGER_RPC_URL:config.url,LEDGER_RPC_PROVIDER:config.provider,...(config.ws?{LEDGER_WS_URL:config.ws}:{}),SOLANA_NETWORK:'devnet'")
s=replace(s,'maxBuffer:256*1024});','maxBuffer:256*1024}).catch(()=>{throw Error(\'Velocity SDK probe unavailable\')});')
changes[p]=s
p='server/velocity/probe.cjs';s=load(p)
s=replace(s,'const url=new URL(process.env.HELIUS_RPC_URL);','const url=new URL(process.env.LEDGER_RPC_URL);')
s=replace(s,"||url.hostname!=='devnet.helius-rpc.com'",'') if "||url.hostname!=='devnet.helius-rpc.com'" in s else s
s=replace(s,"{commitment:'confirmed',disableRetryOnRateLimit:true}","{commitment:'confirmed',disableRetryOnRateLimit:true,...(process.env.LEDGER_WS_URL?{wsEndpoint:process.env.LEDGER_WS_URL}:{})}")
# Preserve legacy heliusSlot field for UI compatibility while adding correct provider name.
s=replace(s,"return {independent,wallet:walletRead,network:'devnet'","return {rpcProvider:process.env.LEDGER_RPC_PROVIDER,independent:{...independent,rpcSlot:slot},wallet:walletRead,network:'devnet'")
changes[p]=s
p='src/velocity-readiness.tsx';s=load(p)
s=replace(s,'  independent?: {','  rpcProvider?: string;\n  independent?: {')
s=replace(s,'    heliusSlot: number;','    heliusSlot: number;\n    rpcSlot?: number;')
s=replace(s,'Helius slot ${data.independent.heliusSlot}','${data.rpcProvider ?? "RPC"} slot ${data.independent.rpcSlot ?? data.independent.heliusSlot}')
changes[p]=s
p='.env.example';s=load(p)
if 'ORBITFLARE_RPC_URL=' not in s:s+='\n# Server only: copy the Devnet endpoints from your provider dashboard.\nRPC_PROVIDER=\nORBITFLARE_RPC_URL=\nORBITFLARE_WS_URL=\nSOLANA_NETWORK=devnet\n'
changes[p]=s
for p,s in changes.items(): (root/p).write_text(s,encoding='utf-8')
for p in ['server/rpc-provider.cjs','tests/orbitflare-rpc.test.mjs']:
    (root/p).parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(here/p,root/p)
print('OrbitFlare RPC integration installed; no credentials written.')
