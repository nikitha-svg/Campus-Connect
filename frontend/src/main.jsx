import React, {useEffect, useState} from 'react'
import {createRoot} from 'react-dom/client'
import Campus, {PLACES} from './Campus.jsx'
import Panel from './Panels.jsx'
import Login from './Login.jsx'
import './style.css'

const PORTAL = {student:'student', organizer:'organizer', admin:'admin'}  // building id -> required role
const webgl = !!document.createElement('canvas').getContext('webgl2')

function App(){
  const [started,setStarted]=useState(false), [ready,setReady]=useState(!webgl)
  const [place,setPlace]=useState(null), [user,setUser]=useState(null)
  const [data,setData]=useState(null), [msg,setMsg]=useState('')
  const call=async(url,method='GET',body)=>{
    const r=await fetch(url,{method,headers:{'Content-Type':'application/json'},body:body&&JSON.stringify(body)})
    const j=await r.json().catch(()=>({error:'Flask is not reachable. Start backend/app.py.'}))
    if(!r.ok){ if(r.status===401&&url!=='/api/login') setUser(null); throw new Error(j.error) }
    return j }
  const load=()=>call('/api/data').then(setData).catch(e=>setMsg(e.message))
  const send=async(url,method,body)=>{ try{await call(url,method,body);setMsg('Saved');await load();return true}
    catch(e){setMsg(e.message);return false} }
  const open=id=>{ setMsg(''); setPlace(id); load() }
  const login=async form=>{ const j=await call('/api/login','POST',form); setData(null); setMsg(''); setUser(j.user); await load() }
  const logout=async()=>{ try{ await call('/api/logout','POST',{}); setUser(null); setData(null); setPlace(null) }catch(e){setMsg(e.message)} }
  useEffect(()=>{ call('/api/me').then(j=>setUser(j.user)).catch(()=>{}) },[])
  useEffect(()=>{ const f=e=>e.key==='Escape'&&setPlace(null); addEventListener('keydown',f); return ()=>removeEventListener('keydown',f) },[])
  const p=PLACES.find(x=>x.id===place), portal=PORTAL[place], locked=portal&&user?.role!==portal
  return <>
    {webgl ? <Campus started={started} place={place} onPick={id=>started&&open(id)} onReady={()=>setReady(true)}/>
      : <div className="flat">{PLACES.map(x=><button key={x.id} onClick={()=>{setStarted(true);open(x.id)}}>{x.name}</button>)}</div>}
    {!ready && <div className="loader"><i/><i/><i/><p>Building your campus</p></div>}
    {!started ? <div className="intro">
        <h1>CampusConnect</h1><p>Your campus. Your events. Your world.</p>
        <button onClick={()=>setStarted(true)}>Start exploring</button>
        <small>Drag to look, scroll to zoom, WASD to walk, click a building</small>
      </div> : p && <aside key={p.id}>
        <button onClick={()=>setPlace(null)}>Back to campus</button>
        <h2>{p.name}</h2><p>{p.about}</p>
        {locked ? <Login key={p.id} portal={portal} current={user} onLogin={login}/> : <>
          {user&&<div className="row"><span>Signed in as {user.name}</span><button onClick={logout}>Log out</button></div>}
          {msg && <p role="status">{msg}</p>}
          {data ? <Panel place={place} user={user} data={data} send={send} go={open}/> : <p>Loading from the database…</p>}
        </>}
      </aside>}
  </>
}
createRoot(document.getElementById('root')).render(<App/>)
