export type Trace={method:string;path:string;status:number;ms:number;request?:unknown;response?:unknown}
export async function api<T>(path:string,method='GET',body?:unknown):Promise<T>{
 const start=performance.now();let status=0;let response:unknown;
 try{const r=await fetch('/api'+path,{method,headers:{'Content-Type':'application/json'},credentials:'same-origin',...(body===undefined?{}:{body:JSON.stringify(body)})});status=r.status;response=await r.json();if(!r.ok)throw Error((response as {erro:string}).erro||'Erro na requisição');return response as T}
 finally{window.dispatchEvent(new CustomEvent<Trace>('api-trace',{detail:{method,path:'/api'+path,status,ms:Math.round(performance.now()-start),request:path==='/login'?'[credenciais omitidas]':body&&typeof body==='object'&&'senha' in body?{...body,senha:'[omitida]'}:body,response}}))}
}
