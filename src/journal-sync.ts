// JSONB may reorder keys. Preserve array order, normalize object keys for comparisons.
export function canonical(value:unknown):string{return JSON.stringify(value,(_k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);}
export function syncDecision(previous:string|null,remote:string|null,changed:boolean):'none'|'insert'|'update'|'conflict'{if(!changed)return 'none';if(previous!==remote)return 'conflict';return remote===null?'insert':'update';}
