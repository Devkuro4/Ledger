import {rpc,validAddress} from './solana.ts';
export const GENESIS='EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG';
export const PROGRAM='vELoC1audYbSYVRXn1vPaV8Axoa9oU6BYmNGZZBDZ1P';
export const MINT='GqmEqYsy8EyvofDpmtFxK8zhYrgWgNokAtYoduQdL7v6';
type Account={value:null|{executable:boolean;owner:string}};
export async function preflight(address?:string,fetcher:typeof fetch=fetch){
 const call=<T>(method:Parameters<typeof rpc>[1],params:unknown[])=>rpc<T>('devnet',method,params,fetcher);
 if(address&&!validAddress(address))throw Error('Invalid public wallet address');
 const genesis=await call<string>('getGenesisHash',[]);
 if(genesis!==GENESIS)throw Error('Unexpected cluster genesis hash; refusing to continue');
 const [program,mint]=await Promise.all([call<Account>('getAccountInfo',[PROGRAM,{encoding:'base64',commitment:'confirmed'}]),call<Account>('getAccountInfo',[MINT,{encoding:'base64',commitment:'confirmed'}])]);
 const executable=program.value?.executable===true;
 const mintPresent=!!mint.value&&!mint.value.executable&&['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA','TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'].includes(mint.value.owner);
 let lamports:number|null=null;
 if(address){const b=await call<{value:number}>('getBalance',[address,{commitment:'confirmed'}]);if(!Number.isSafeInteger(b.value)||b.value<0)throw Error('Invalid balance response');lamports=b.value;}
 return {genesis,executable,mintPresent,lamports,readyForSdkProbe:executable&&mintPresent};
}
