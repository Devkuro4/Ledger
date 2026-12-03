// Only replace local state when it is known clean, identical, or empty.
export function bootstrapDecision(local:string,cloud:string|null,empty:string,previous:string|null):'load'|'keep'|'conflict'|'upload'{
 if(cloud===local)return 'keep';
 if(cloud===null)return local===empty?'keep':previous===null?'upload': 'conflict';
 if(local===empty||local===previous)return 'load';
 return 'conflict';
}
export function refreshDecision(local:string,baseline:string,remoteChanged:boolean):'none'|'load'|'conflict'{return !remoteChanged?'none':local===baseline?'load':'conflict';}

// A successful write may have lost its HTTP response. Accept an identical
// authoritative payload rather than reporting a false concurrent conflict.
export function writeDecision(local:string,baseline:string,remote:string|null,previousRevision:string|null,remoteRevision:string|null):'none'|'ack'|'insert'|'update'|'conflict'{
 if(local===remote)return 'ack';
 if(local===baseline)return 'none';
 if(previousRevision!==remoteRevision)return 'conflict';
 return remoteRevision===null?'insert':'update';
}
export function transientCloudError(error:unknown):boolean{
 const e=error as {message?:string;status?:number;code?:string;name?:string}|null;
 return !!e&&(e.name==='AuthRetryableFetchError'||[408,429,500,502,503,504].includes(Number(e.status))||/failed to fetch|networkerror|network request failed|fetch failed|load failed|connection reset|temporarily unavailable/i.test(e.message||'')||['PGRST000','PGRST001','PGRST002','PGRST003','08000','08006','57014'].includes(e.code||''));
}
