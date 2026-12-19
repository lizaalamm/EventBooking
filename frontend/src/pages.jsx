import {useState} from 'react';
import {api,rs} from './api';

export function Login({note,onLogin}){
  const [f,set]=useState({username:'',password:''}),[signup,setSignup]=useState(false);
  return <div className="login"><form onSubmit={e=>{e.preventDefault();onLogin(f,signup)}}>
    <h1>Eventide</h1><p>Plan events, sell seats, track everything.</p>{note}
    {['username','password'].map(k=><label key={k}>{k}<input type={k==='password'?'password':'text'} autoComplete="off" value={f[k]} onChange={e=>set({...f,[k]:e.target.value})} required/></label>)}
    <button>{signup?'Create account':'Log in'}</button>
    <button type="button" className="alt" onClick={()=>setSignup(!signup)}>{signup?'I already have an account':'Sign up'}</button></form></div>;
}
export function Dashboard({events,report,crew,user,go}){
  const sold=report.reduce((s,r)=>s+r.QTY,0);
  const stats=[['Events',events.length],[crew?'Tickets sold':'My tickets',sold],[crew?'Revenue':'My spending',rs(report.at(-1)?.RUNNING_TOTAL)],['Seats open',events.reduce((s,e)=>s+e.SEATS_LEFT,0)]];
  return <><div className="hero"><h2>Welcome back, {user.name}</h2><p>Find an event, book your seats and plan the day.</p><button onClick={()=>go('Events')}>Browse events</button></div><div className="grid">{stats.map(([k,v])=><div className="card stat" key={k}><span>{k}</span><b>{v}</b></div>)}</div>
    <h3>Bookings and running revenue</h3>
    <div className="card scroll"><table><thead><tr>{['#','User','Event','Qty','Amount','Running total'].map(h=><th key={h}>{h}</th>)}</tr></thead>
    <tbody>{report.map(r=><tr key={r.BOOKING_ID}><td>{r.BOOKING_ID}</td><td>{r.USERNAME}</td><td>{r.TITLE}</td><td>{r.QTY}</td><td>{rs(r.AMOUNT)}</td><td>{rs(r.RUNNING_TOTAL)}</td></tr>)}</tbody></table>
    {!report.length&&<p>No bookings yet. Book your first ticket.</p>}</div></>;
}
export function Events({events,categories,admin,crew,run,load,go,setSelected,setEditing}){
  const [q,setQ]=useState(''),[cat,setCat]=useState('');
  const list=events.filter(e=>(!cat||e.CATEGORY===cat)&&(e.TITLE+e.CITY+e.VENUE).toLowerCase().includes(q.toLowerCase()));
  const open=(e,p)=>{setSelected(e.EVENT_ID);go(p)};
  return <><div className="bar"><input placeholder="Search title, venue or city" value={q} onChange={e=>setQ(e.target.value)}/>
    <select value={cat} onChange={e=>setCat(e.target.value)}><option value="">All categories</option>{categories.map(c=><option key={c.ID}>{c.NAME}</option>)}</select></div>
    <div className="grid">{list.map(e=><article className="card" key={e.EVENT_ID}>
      <span className={'tag '+e.STATUS.split(' ')[0]}>{e.STATUS}</span>{!e.PUBLISHED&&<span className="tag FEW">Pending approval</span>}<h3>{e.TITLE}</h3>
      <p>{e.EVENT_DATE} · {e.VENUE}, {e.CITY}</p><b>{rs(e.PRICE)}</b>
      <progress value={e.TOTAL_SEATS-e.SEATS_LEFT} max={e.TOTAL_SEATS}/><small>{e.SEATS_LEFT} of {e.TOTAL_SEATS} seats left</small>
      <div>{(admin||!crew)&&<button onClick={()=>open(e,'Book tickets')}>Book</button>}{crew&&<button className="alt" onClick={()=>open(e,'Planner')}>Plan</button>}
      {crew&&<button className="alt" onClick={()=>{setEditing(e);go('Add event')}}>Edit</button>}{admin&&<>
      <button className="alt" onClick={()=>run(async()=>{const d=await api('/events/'+e.EVENT_ID,'DELETE');await load();return d})}>Delete</button><button className="alt" onClick={()=>run(async()=>{const d=await api('/events/'+e.EVENT_ID+'/publish','PUT',{published:e.PUBLISHED?0:1});await load();return d})}>{e.PUBLISHED?'Unpublish':'Publish'}</button></>}</div>
    </article>)}</div>{!list.length&&<p>No events match.</p>}</>;
}
export function EventForm({editing,categories,venues,run,load,go}){
  const E=editing||{};
  const [f,set]=useState({title:E.TITLE||'',category_id:E.CATEGORY_ID||'',venue_id:E.VENUE_ID||'',event_date:E.EVENT_DATE||'',price:E.PRICE??'',total_seats:E.TOTAL_SEATS||''});
  const bind=k=>({value:f[k],required:true,onChange:e=>set({...f,[k]:e.target.value})});
  const save=async e=>{e.preventDefault();if(await run(async()=>{await api('/events'+(E.EVENT_ID?'/'+E.EVENT_ID:''),E.EVENT_ID?'PUT':'POST',f);await load()}))go('Events')};
  return <form className="card form" onSubmit={save}>
    <label>Title<input {...bind('title')}/></label>
    {[['Category','category_id',categories],['Venue','venue_id',venues]].map(([l,k,list])=><label key={k}>{l}<select {...bind(k)}><option value="">Choose</option>{list.map(x=><option key={x.ID} value={x.ID}>{x.NAME}</option>)}</select></label>)}
    <label>Date<input type="date" {...bind('event_date')}/></label><label>Price<input type="number" min="0" {...bind('price')}/></label>
    <label>Total seats<input type="number" min="1" {...bind('total_seats')}/></label><button>Save event</button></form>;
}
export const Picker=({events,selected,setSelected})=><label>Event<select value={selected} onChange={e=>setSelected(+e.target.value||'')}><option value="">Choose an event</option>{events.map(e=><option key={e.EVENT_ID} value={e.EVENT_ID}>{e.TITLE}</option>)}</select></label>;
export function Booking(p){
  const [qty,setQty]=useState(1),[id,setId]=useState(()=>crypto.randomUUID());
  const ev=p.events.find(e=>e.EVENT_ID===p.selected);
  return <div className="card form"><Picker {...p}/><label>Tickets (5 or more get 10% off)<input type="number" min="1" max="10" value={qty} onChange={e=>setQty(e.target.value)}/></label>
    {ev&&<h3>Total {rs(ev.PRICE*qty*(qty>=5?0.9:1))}</h3>}
    <button onClick={()=>p.run(async()=>{const d=await api('/bookings','POST',{event_id:p.selected,qty,client_request_id:id});await p.load();return d})}>Confirm booking</button>
    <small>Request ID: {id}</small><button className="alt" onClick={()=>setId(crypto.randomUUID())}>Start new booking</button></div>;
}
