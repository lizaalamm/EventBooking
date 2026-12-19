import {useState,useEffect} from 'react';
import {api} from './api';
import {Picker} from './pages';

function useList(url,run){
  const [list,set]=useState([]);
  const reload=async()=>set(url?await api(url):[]);
  useEffect(()=>{set([]);run(reload)},[url]);
  return [list,reload];
}
export function Planner(p){
  const url=p.selected&&'/tasks/'+p.selected;
  const [tasks,reload]=useList(url,p.run),[title,setTitle]=useState('');
  const act=(...a)=>p.run(async()=>{const d=await api(...a);await reload();return d});
  return <div className="card form"><Picker {...p}/>{p.selected&&<>
    <form className="bar" onSubmit={async e=>{e.preventDefault();if(await act(url,'POST',{title}))setTitle('')}}><input placeholder="New task, e.g. confirm sound system" value={title} onChange={e=>setTitle(e.target.value)} required/><button>Add task</button></form>
    <progress value={tasks.filter(t=>t.done).length} max={tasks.length||1}/>
    {tasks.map(t=><div className="row" key={t._id}><label className="check"><input type="checkbox" checked={t.done} onChange={()=>act('/tasks/'+t._id,'PUT',{done:!t.done})}/>{t.title}</label><button className="alt" onClick={()=>act('/tasks/'+t._id,'DELETE')}>Remove</button></div>)}
  </>}</div>;
}
export function Feedback(p){
  const url=p.selected&&'/feedback/'+p.selected;
  const [list,reload]=useList(url,p.run),[f,set]=useState({rating:5,comment:''});
  const send=e=>{e.preventDefault();p.run(async()=>{const d=await api(url,'POST',f);set({...f,comment:''});await reload();return d})};
  return <div className="card form"><Picker {...p}/>{p.selected&&<>
    <form className="bar" onSubmit={send}><select value={f.rating} onChange={e=>set({...f,rating:e.target.value})}>{[5,4,3,2,1].map(n=><option key={n} value={n}>{n} stars</option>)}</select>
    <input placeholder="Your comment" maxLength="300" value={f.comment} onChange={e=>set({...f,comment:e.target.value})} required/><button>Save</button></form>
    {list.map(n=><p key={n._id}><b>{n.user}</b> {'★'.repeat(n.rating)}<br/>{n.comment}</p>)}</>}</div>;
}
