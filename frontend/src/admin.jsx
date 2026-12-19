import {useState,useEffect} from 'react';
import {api,rs} from './api';

export function Tickets({report,events,user,go}){
  const mine=report.filter(r=>r.USERNAME===user.name);
  return <><div className="grid">{mine.map(r=>{const e=events.find(x=>x.TITLE===r.TITLE);return <div className="card ticket" key={r.BOOKING_ID}>
    <small>Booking #{r.BOOKING_ID}</small><h3>{r.TITLE}</h3><p>{e&&`${e.EVENT_DATE} · ${e.VENUE}, ${e.CITY}`}</p><p>{r.QTY} ticket(s) · <b>{rs(r.AMOUNT)}</b></p></div>})}</div>
    {!mine.length&&<div className="card"><p>You have no tickets yet.</p><button onClick={()=>go('Events')}>Browse events</button></div>}</>;
}
function csv(rows){
  if(!rows.length) return;
  const cell=v=>'"'+String(v).replace(/^[=+\-@]/,"'$&").replaceAll('"','""')+'"';
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([[Object.keys(rows[0]),...rows.map(Object.values)].map(r=>r.map(cell).join(',')).join('\n')],{type:'text/csv'}));
  a.download='bookings.csv';a.click();
}
export function Admin({run,load,report,go}){
  const [d,set]=useState({categories:[],top:[],users:[]}),[v,setV]=useState({name:'',city:'',capacity:''});
  const refresh=async()=>set(await api('/admin'));
  useEffect(()=>{run(refresh)},[]);
  const max=Math.max(1,...d.categories.map(c=>c.REVENUE));
  return <><div className="bar"><button onClick={()=>go('Add event')}>Add event</button><button onClick={()=>go('Events')}>Manage events</button><button className="alt" onClick={()=>csv(report)}>Export bookings (CSV)</button></div>
    <div className="two">
      <div className="card"><h3>Revenue by category</h3>{d.categories.map(c=><div key={c.NAME}>{c.NAME} <b>{rs(c.REVENUE)}</b><progress value={c.REVENUE} max={max}/></div>)}{!d.categories.length&&<p>No sales yet.</p>}</div>
      <form className="card form" onSubmit={e=>{e.preventDefault();run(async()=>{const r=await api('/venues','POST',v);await load();setV({name:'',city:'',capacity:''});return r})}}><h3>Add a venue</h3>
        {Object.keys(v).map(k=><input key={k} placeholder={k} type={k==='capacity'?'number':'text'} value={v[k]} onChange={e=>setV({...v,[k]:e.target.value})} required/>)}<button>Add venue</button></form>
    </div>
    <div className="card scroll"><h3>Best sellers by city</h3><table><tbody>{d.top.map(t=><tr key={t.TITLE}><td>{t.CITY}</td><td>#{t.CITY_RANK}</td><td>{t.TITLE}</td><td>{t.SOLD} sold</td></tr>)}</tbody></table></div>
    <div className="card scroll"><h3>Users and roles</h3><table><tbody>{d.users.map(u=><tr key={u.USER_ID}><td>{u.USERNAME}</td><td><span className="tag">{u.ROLE_NAME}</span></td>
      <td><select value={u.ROLE_NAME} onChange={e=>run(async()=>{const r=await api('/users/'+u.USER_ID+'/role','PUT',{role:e.target.value});await refresh();return r})}>{['admin','staff','customer'].map(r=><option key={r}>{r}</option>)}</select></td></tr>)}</tbody></table></div></>;
}
