import {useState,useEffect} from 'react';
import {createRoot} from 'react-dom/client';
import {api,setToken} from './api';
import {Login,Events,EventForm,Booking} from './pages';
import {Planner,Feedback} from './planner';
import {Admin} from './admin';
import {Dashboard,Tickets,Bookings,CheckIn,Refunds,Users,Activity,Notifications,Profile} from './roles';
import './style.css';

function App(){
  const [user,setUser]=useState(null),[page,setPage]=useState('Dashboard'),[msg,setMsg]=useState(null);
  const [data,setData]=useState({events:[],report:[],categories:[],venues:[]});
  const [selected,setSelected]=useState(''),[editing,setEditing]=useState(null);
  const run=async f=>{setMsg(null);try{const d=await f();if(d?.message)setMsg({text:d.message});return true}catch(e){setMsg({text:e.message,bad:true});return false}};
  const load=async()=>{const [events,report,look]=await Promise.all([api('/events'),api('/report'),api('/lookups')]);setData({events,report,...look})};
  useEffect(()=>{if(user)run(load)},[user]);
  const go=p=>{setPage(p);setMsg(null)};
  const note=msg&&<p role="status" className={'msg'+(msg.bad?' bad':'')}>{msg.text}</p>;
  if(!user) return <Login note={note} onLogin={(f,signup)=>run(async()=>{if(signup)await api('/register','POST',f);const d=await api('/login','POST',f);setToken(d.token);setUser(d.user)})}/>;
  const admin=user.role==='admin',staff=user.role==='staff',crew=admin||staff,has=k=>admin||(staff&&user.perms?.includes(k));
  const p={...data,user,admin,crew,run,load,go,selected,setSelected,editing,setEditing};
  const pages={Dashboard,Events,...(!staff&&{'Book tickets':Booking,'My tickets':Tickets}),...(has('manage_bookings')&&{Bookings}),...(has('verify_tickets')&&{'Check-in':CheckIn}),
    ...(has('manage_events')&&{'Add event':EventForm}),...(crew&&{Planner}),Feedback,...(admin&&{Refunds,Users,'Admin panel':Admin}),...(crew&&{Activity}),Notifications,Profile};
  const Page=pages[page]||Dashboard;
  return <div className="shell">
    <aside><h2>Eventide</h2>{Object.keys(pages).map(n=><button key={n} className={n===page?'on':''} onClick={()=>{if(n==='Add event')setEditing(null);go(n)}}>{n}</button>)}
      <div className="who">{user.name} · {user.role}<button onClick={()=>{setToken('');setUser(null);go('Dashboard')}}>Log out</button></div></aside>
    <main><h1>{page==='Add event'&&editing?'Edit event':page}</h1>{note}<Page {...p}/></main>
  </div>;
}
createRoot(document.getElementById('root')).render(<App/>);
