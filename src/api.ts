import {supabase} from './auth';
import {sessionRequest} from './session-request';
export const apiBase=(import.meta.env.VITE_API_BASE_URL||'').replace(/\/+$/,'');
type Token={token:string;user:string};
let refreshing:Promise<Token>|null=null;
async function getToken():Promise<Token>{if(!supabase)throw Error('Authentication is not configured');const {data,error}=await supabase.auth.getSession();if(error||!data.session)throw Error('Sign in to use the secure API');return {token:data.session.access_token,user:data.session.user.id};}
async function refresh(previous:Token):Promise<Token>{const current=await getToken();if(current.user!==previous.user)throw Error('Account changed; retry from your current workspace');if(current.token!==previous.token)return current;if(!refreshing){refreshing=(async()=>{const {data,error}=await supabase!.auth.refreshSession();if(error||!data.session)throw Error('Session expired. Please sign in again.');return {token:data.session.access_token,user:data.session.user.id};})().finally(()=>{refreshing=null});}return refreshing;}
export async function apiPost(path:string,body:unknown,requireSession=false){
 const send=(token?:string)=>fetch(`${apiBase}${path}`,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},body:JSON.stringify(body),signal:AbortSignal.timeout(90000)});
 const r=apiBase||requireSession?await sessionRequest(getToken,refresh,send):await send();let j;try{j=await r.json()}catch{throw Error('API unavailable; check backend deployment')};if(!r.ok)throw Error(r.status===401?'Session expired or invalid. Please sign in again.':j.error||`API HTTP ${r.status}`);return j;
}
export const rpcFetcher:typeof fetch=async(input,init)=>{if(!apiBase)return fetch(input,init);const j=await apiPost('/api/rpc',JSON.parse(String(init?.body)));return new Response(JSON.stringify(j),{status:200,headers:{'Content-Type':'application/json'}});};
