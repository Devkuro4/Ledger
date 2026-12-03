// Only replace local state when it is known clean, identical, or empty.
export function bootstrapDecision(local:string,cloud:string|null,empty:string,previous:string|null):'load'|'keep'|'conflict'|'upload'{
 if(cloud===local)return 'keep';
 if(cloud===null)return local===empty?'keep':previous===null?'upload': 'conflict';
 if(local===empty||local===previous)return 'load';
 return 'conflict';
}
export function refreshDecision(local:string,baseline:string,remoteChanged:boolean):'none'|'load'|'conflict'{return !remoteChanged?'none':local===baseline?'load':'conflict';}
