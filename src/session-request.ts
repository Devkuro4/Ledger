// Retry only authentication failures, before the protected operation is executed.
export async function sessionRequest<T extends {status:number}>(getToken:()=>Promise<{token:string;user:string}>,refresh:(previous:{token:string;user:string})=>Promise<{token:string;user:string}>,send:(token:string)=>Promise<T>):Promise<T>{
 const first=await getToken();const result=await send(first.token);if(result.status!==401)return result;
 const next=await refresh(first);if(next.user!==first.user)throw Error('Account changed; please retry from your current workspace');return send(next.token);
}
