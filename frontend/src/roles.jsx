import {useState,useEffect} from 'react';
import QRCode from 'qrcode';
import {api,rs} from './api';
const PERMS=['manage_events','manage_bookings','verify_tickets'],ROLES=['admin','staff','customer'];
const useGet=(url,run)=>{const [d,set]=useState(null);const reload=()=>run(async()=>{set(await api(url))});useEffect(()=>{reload()},[]);return [d,reload]};
const Table=({head,rows})=><div className="card scroll"><table><thead><tr>{head.map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={i}>{r.map((c,j)=><td key={j}>{c}</td>)}</tr>)}</tbody></table>{!rows.length&&<p>Nothing here yet.</p>}</div>;
function Qr({code}){const [u,set]=useState('');useEffect(()=>{QRCode.toDataURL(code,{width:140,margin:1}).then(set)},[code]);return u?<img src={u} alt="QR code"/>:null}

export function Dashboard({user,report,run}){
  const [s]=useGet('/stats',run);
  return <><div className="hero"><h2>Welcome back, {user.name}</h2><p>Signed in as {user.role}.</p></div>
    <div className="grid">{Object.entries(s||{}).map(([k,v])=><div className="card stat" key={k}><span>{k.toLowerCase().replaceAll('_',' ')}</span><b>{/REVENUE|SPENT/.test(k)?rs(v):v}</b></div>)}</div>
    {report.length>0&&<><h3>Bookings and running revenue</h3><Table head={['#','User','Event','Qty','Amount','Running total']} rows={report.map(r=>[r.BOOKING_ID,r.USERNAME,r.TITLE,r.QTY,rs(r.AMOUNT),rs(r.RUNNING_TOTAL)])}/></>}</>;
}
export function Tickets({run,load}){
  const [rows,reload]=useGet('/my-bookings',run);
  return <div className="grid">{(rows||[]).map(r=><div className="card ticket" key={r.BOOKING_ID}>
    <span className={'tag '+(r.STATUS==='ACTIVE'?'':'SOLD')}>{r.CHECKED_IN?'Checked in':r.STATUS}</span><h3>{r.TITLE}</h3>
    <p>{r.EVENT_DATE} · {r.QTY} ticket(s) · <b>{rs(r.AMOUNT)}</b></p>
    {r.STATUS==='ACTIVE'&&<><Qr code={r.TICKET_CODE}/><small>Code: {r.TICKET_CODE}</small></>}
    {r.REFUND_STATUS&&<p>Refund: {r.REFUND_STATUS}</p>}
    {r.STATUS==='ACTIVE'&&!r.CHECKED_IN&&<button className="alt" onClick={()=>run(async()=>{const d=await api('/bookings/'+r.BOOKING_ID+'/cancel','POST');await reload();await load();return d})}>Cancel booking</button>}</div>)}
    {rows&&!rows.length&&<p>No bookings yet.</p>}</div>;
}
export function Bookings({run}){
  const [rows]=useGet('/bookings',run);
  return <Table head={['#','Customer','Event','Qty','Amount','Status','Checked in']} rows={(rows||[]).map(r=>[r.BOOKING_ID,r.USERNAME,r.TITLE,r.QTY,rs(r.AMOUNT),r.STATUS,r.CHECKED_IN?'Yes':'No'])}/>;
}
export function CheckIn({run}){
  const [code,setCode]=useState('');
  return <form className="card form" onSubmit={e=>{e.preventDefault();run(async()=>{const d=await api('/checkin','POST',{code});setCode('');return d})}}>
    <h3>Verify a ticket</h3><input placeholder="Ticket code" value={code} onChange={e=>setCode(e.target.value)} required/><button>Check in</button></form>;
}
export function Refunds({run}){
  const [rows,reload]=useGet('/refunds',run);
  const decide=(id,decision)=>run(async()=>{const d=await api('/refunds/'+id,'PUT',{decision});await reload();return d});
  return <Table head={['#','Customer','Event','Amount','Status','']} rows={(rows||[]).map(r=>[r.REFUND_ID,r.USERNAME,r.TITLE,rs(r.AMOUNT),r.STATUS,
    r.STATUS==='PENDING'&&<><button onClick={()=>decide(r.REFUND_ID,'APPROVED')}>Approve</button><button className="alt" onClick={()=>decide(r.REFUND_ID,'REJECTED')}>Reject</button></>])}/>;
}
export function Users({run,events}){
  const [rows,reload]=useGet('/users',run),[f,set]=useState({username:'',password:'',role:'customer'}),[pick,setPick]=useState({});
  const act=(...a)=>run(async()=>{const d=await api(...a);await reload();return d});
  const roleSel=(v,fn)=><select value={v} onChange={e=>fn(e.target.value)}>{ROLES.map(r=><option key={r}>{r}</option>)}</select>;
  return <><form className="card form" onSubmit={e=>{e.preventDefault();act('/users','POST',f)}}><h3>Create user</h3>
    <input placeholder="username" value={f.username} onChange={e=>set({...f,username:e.target.value})} required/>
    <input placeholder="password (6+ characters)" type="password" value={f.password} onChange={e=>set({...f,password:e.target.value})} required/>
    {roleSel(f.role,role=>set({...f,role}))}<button>Create user</button></form>
    {(rows||[]).map(u=>{const has=(u.PERMS||'').split(',').filter(Boolean),ev=(u.EVENTS||'').split(',').filter(Boolean);
      return <div className="card" key={u.USER_ID}><div className="row"><b>{u.USERNAME}</b>{roleSel(u.ROLE_NAME,role=>act('/users/'+u.USER_ID+'/role','PUT',{role}))}
        <button className="alt" onClick={()=>act('/users/'+u.USER_ID+'/active','PUT',{active:u.ACTIVE?0:1})}>{u.ACTIVE?'Deactivate':'Activate'}</button></div>
        {u.ROLE_NAME==='staff'&&<><div className="bar">{PERMS.map(p=><label className="check" key={p}><input type="checkbox" checked={has.includes(p)} onChange={()=>act('/users/'+u.USER_ID+'/perms','PUT',{perms:has.includes(p)?has.filter(x=>x!==p):[...has,p]})}/>{p.replace('_',' ')}</label>)}</div>
        <div className="bar">{ev.map(id=><span className="tag" key={id}>{events.find(e=>e.EVENT_ID==id)?.TITLE||'#'+id}<button className="alt" onClick={()=>act('/users/'+u.USER_ID+'/assign/'+id,'DELETE')}>×</button></span>)}
          <select value={pick[u.USER_ID]||''} onChange={e=>setPick({...pick,[u.USER_ID]:e.target.value})}><option value="">Assign event</option>{events.map(e=><option key={e.EVENT_ID} value={e.EVENT_ID}>{e.TITLE}</option>)}</select>
          <button onClick={()=>pick[u.USER_ID]&&act('/users/'+u.USER_ID+'/assign','POST',{event_id:+pick[u.USER_ID]})}>Assign</button></div></>}</div>})}</>;
}
export function Activity({run}){
  const [rows]=useGet('/activity',run);
  return <Table head={['When','User','Action','Details']} rows={(rows||[]).map(r=>[new Date(r.at).toLocaleString(),r.user,r.action,r.detail])}/>;
}
export function Notifications({run}){
  const [rows,reload]=useGet('/notifications',run);
  return <div className="card"><button className="alt" onClick={()=>run(async()=>{const d=await api('/notifications/read','PUT');await reload();return d})}>Mark all read</button>
    {(rows||[]).map(n=><p key={n._id}><b>{n.read?'':'• '}</b>{n.text}<br/><small>{new Date(n.at).toLocaleString()}</small></p>)}{rows&&!rows.length&&<p>No notifications.</p>}</div>;
}
export function Profile({run,user}){
  const [f,set]=useState({old:'',new:''});
  return <form className="card form" onSubmit={e=>{e.preventDefault();run(async()=>{const d=await api('/me/password','PUT',f);set({old:'',new:''});return d})}}>
    <h3>{user.name} ({user.role})</h3>{[['old','Current password'],['new','New password (6+)']].map(([k,l])=><input key={k} type="password" placeholder={l} value={f[k]} onChange={e=>set({...f,[k]:e.target.value})} required/>)}<button>Change password</button></form>;
}
