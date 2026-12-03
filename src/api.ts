import {supabase} from './auth';
export const apiBase=(import.meta.env.VITE_API_BASE_URL||'').replace(/\/+$/,'');
export async function apiPost(path:string,body:unknown){
 const headers:Record<string,string>={'Content-Type':'application/json'};
 if(apiBase){if(!supabase)throw Error('Authentication is not configured');const {data,error}=await supabase.auth.getSession();if(error||!data.session)throw Error('Sign in to use the secure API');headers.Authorization=`Bearer ${data.session.access_token}`;}
 const r=await fetch(`${apiBase}${path}`,{method:'POST',headers,body:JSON.stringify(body),signal:AbortSignal.timeout(90000)});let j;try{j=await r.json()}catch{throw Error('API unavailable; check backend deployment')};if(!r.ok)throw Error(j.error||`API HTTP ${r.status}`);return j;
}

export const rpcFetcher:typeof fetch=async(input,init)=>{if(!apiBase)return fetch(input,init);const j=await apiPost('/api/rpc',JSON.parse(String(init?.body)));return new Response(JSON.stringify(j),{status:200,headers:{'Content-Type':'application/json'}});};
