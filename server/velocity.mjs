import {execFile} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';
const run=promisify(execFile);
export async function velocityProbe(env){
 const {stdout}=await run(process.execPath,[fileURLToPath(new URL('./velocity/probe.cjs',import.meta.url))],{env:{PATH:process.env.PATH,HELIUS_RPC_URL:env.HELIUS_RPC_URL,SOLANA_NETWORK:'devnet'},timeout:45000,maxBuffer:256*1024});
 const line=stdout.split('\n').find(x=>x.startsWith('LEDGER_PROBE '));
 if(!line)throw Error('Missing SDK result');
 return JSON.parse(line.slice(13));
}
