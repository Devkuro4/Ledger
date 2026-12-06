import { authenticatedRequest, supabase } from './auth';
export const apiBase=(import.meta.env.VITE_API_BASE_URL||'').replace(/\/+$/,'');
export async function apiPost(path:string,body:unknown,requireSession=false){
 const send=(token?:string)=>fetch(`${apiBase}${path}`,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},body:JSON.stringify(body),signal:AbortSignal.timeout(90000)});
 const publicMarket=!requireSession&&['/api/market/candles','/api/market/depth','/api/phoenix/depth'].includes(path);
 const session=publicMarket&&supabase?(await supabase.auth.getSession()).data.session:null;
 let r:Response;try{r=publicMarket&&!session?await send():apiBase||requireSession?await authenticatedRequest(send):await send()}catch(error){if(error instanceof TypeError||error instanceof DOMException)throw Error('Could not connect. Check your internet connection and try again.');throw error;}let j;try{j=await r.json()}catch{throw Error('Service temporarily unavailable. Please try again.')};if(!r.ok)throw Error(r.status===401?'Session expired or invalid. Please sign in again.':j.error||'Request could not be completed. Please try again.');return j;
}
export const rpcFetcher:typeof fetch=async(input,init)=>{if(!apiBase)return fetch(input,init);const j=await apiPost('/api/rpc',JSON.parse(String(init?.body)));return new Response(JSON.stringify(j),{status:200,headers:{'Content-Type':'application/json'}});};
