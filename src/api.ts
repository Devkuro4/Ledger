import { authenticatedRequest, supabase } from './auth';
export const apiBase=(import.meta.env.VITE_API_BASE_URL||'').replace(/\/+$/,'');
export async function apiPost(path:string,body:unknown,requireSession=false){
 const send=(token?:string)=>fetch(`${apiBase}${path}`,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},body:JSON.stringify(body),signal:AbortSignal.timeout(90000)});
 const publicMarket=!requireSession&&['/api/market/candles','/api/market/depth','/api/phoenix/depth'].includes(path);
 const session=publicMarket&&supabase?(await supabase.auth.getSession()).data.session:null;
 const r=publicMarket&&!session?await send():apiBase||requireSession?await authenticatedRequest(send):await send();let j;try{j=await r.json()}catch{throw Error('Market service is waking up or unreachable. Try again in a moment.')};if(!r.ok)throw Error(r.status===401?'Session expired or invalid. Please sign in again.':j.error||`API HTTP ${r.status}`);return j;
}
export const rpcFetcher:typeof fetch=async(input,init)=>{if(!apiBase)return fetch(input,init);const j=await apiPost('/api/rpc',JSON.parse(String(init?.body)));return new Response(JSON.stringify(j),{status:200,headers:{'Content-Type':'application/json'}});};
