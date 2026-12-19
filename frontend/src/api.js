let token='';
export const setToken=t=>{token=t};
export async function api(url,method='GET',body){
  const r=await fetch('/api'+url,{method,headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:body&&JSON.stringify(body)});
  const d=await r.json().catch(()=>({error:'Server not reachable'}));
  if(!r.ok) throw new Error(d.error||'Request failed');
  return d;
}
export const rs=n=>'Rs '+Number(n||0).toLocaleString();
