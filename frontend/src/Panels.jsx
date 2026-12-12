import React, {useState} from 'react'

const Empty=({list,text})=>list.length?null:<p>{text}</p>

export default function Panel({place,user,data,send,go}){
  const uid=user?.user_id
  const [q,setQ]=useState(''), [cat,setCat]=useState('')
  const {events,registrations,users,clubs,venues,feedback,notifications}=data
  const mine=registrations.filter(r=>r.user_id===uid)
  const reg=id=>mine.find(r=>r.event_id===id&&r.status==='registered')
  const submit=(url,fix)=>async e=>{e.preventDefault();const f=e.target,d=Object.fromEntries(new FormData(f));if(await send(url,'POST',fix?fix(d):d))f.reset()}
  const notes=<section><h3>{user?'Notifications':'Upcoming events'}</h3>
    {!user&&events.map(e=><p key={e.event_id}>{e.title}, {e.event_date}</p>)}
    {!(user?notifications:events).length&&<p>Nothing new.</p>}
    {notifications.slice(0,8).map(n=><div className="row" key={n.notification_id}><span>{n.message}</span>
      {!n.is_read&&<button onClick={()=>send(`/api/notifications/${n.notification_id}/read`,'POST')}>Mark read</button>}</div>)}</section>

  if(place==='board') return notes
  if(place==='club') return <>{clubs.map(c=><section key={c.club_id}><h3>{c.club_name}</h3><p>{c.description}</p><small>{c.email}</small></section>)}</>

  if(place==='arena'){
    const list=events.filter(e=>e.status==='approved'&&(!cat||e.category===cat)&&e.title.toLowerCase().includes(q.toLowerCase()))
    return <><input placeholder="Search events" value={q} onChange={e=>setQ(e.target.value)}/>
      <select value={cat} onChange={e=>setCat(e.target.value)}><option value="">All categories</option>{[...new Set(events.map(e=>e.category).filter(Boolean))].map(c=><option key={c}>{c}</option>)}</select>
      <Empty list={list} text="No approved events match."/>
      {list.map(e=><details key={e.event_id}><summary>{e.title}</summary><p>{e.description}</p>
        <p>{e.event_date} at {e.venue_name}, hosted by {e.club_name}. {e.registered} of {e.capacity??'unlimited'} places taken.</p>
        {user?.role!=='student'?<button onClick={()=>go('student')}>Log in to register</button>:reg(e.event_id)?<b>You’re registered</b>:
          <button onClick={()=>send(`/api/events/${e.event_id}/register`,'POST')}>Register</button>}</details>)}</>
  }

  if(place==='student') return <><section><h3>My registrations</h3><Empty list={mine.filter(r=>r.status==='registered')} text="Visit the Event Arena to register."/>
    {mine.filter(r=>r.status==='registered').map(r=>{const fb=feedback.find(f=>f.user_id===uid&&f.event_id===r.event_id)
      return <div key={r.registration_id}><div className="row"><span>{r.title}<br/><small>{r.attended==null?'Attendance not marked':r.attended?'Present':'Absent'}</small></span>
        {!r.attended&&<button onClick={()=>send(`/api/events/${r.event_id}/register`,'DELETE')}>Cancel</button>}</div>
        {fb?<small>Your rating: {fb.rating} of 5</small>:!!r.attended&&<form onSubmit={submit(`/api/events/${r.event_id}/feedback`,d=>({...d,rating:+d.rating}))}>
          <select name="rating" defaultValue="5">{[5,4,3,2,1].map(n=><option key={n}>{n}</option>)}</select><input name="comments" placeholder="Comments"/><button>Send feedback</button></form>}</div>})}</section>{notes}</>

  if(place==='organizer'){
    const own=events.filter(e=>e.created_by===uid)
    return <><form onSubmit={submit('/api/events')}><h3>Create an event</h3>
      <input name="title" placeholder="Title" required maxLength="200"/><input name="category" placeholder="Category"/><textarea name="description" placeholder="Description"/>
      <select name="club_id" required>{clubs.map(c=><option key={c.club_id} value={c.club_id}>{c.club_name}</option>)}</select>
      <select name="venue_id" required>{venues.map(v=><option key={v.venue_id} value={v.venue_id}>{v.venue_name} (holds {v.capacity??'any number'})</option>)}</select>
      <label>Starts<input type="datetime-local" name="event_date" required/></label><label>Registration closes<input type="datetime-local" name="registration_deadline"/></label>
      <input type="number" name="capacity" min="1" placeholder="Capacity" required/><button>Submit for approval</button></form>
      {own.map(e=>{const list=registrations.filter(r=>r.event_id===e.event_id&&r.status==='registered')
        return <details key={e.event_id}><summary>{e.title} ({e.status}, {list.length} registered)</summary><Empty list={list} text="No registrations yet."/>
          {list.map(r=><div className="row" key={r.registration_id}><span>{r.name}</span><button onClick={()=>send(`/api/registrations/${r.registration_id}/attendance`,'PUT',{attended:!r.attended})}>{r.attended?'Present (undo)':'Mark present'}</button></div>)}
          {feedback.filter(f=>f.event_id===e.event_id).map(f=><p key={f.feedback_id}>{f.rating} of 5: {f.comments}</p>)}</details>})}{notes}</>
  }

  const pending=events.filter(e=>e.status==='pending'), live=registrations.filter(r=>r.status==='registered')
  const top=Math.max(1,...events.map(e=>e.registered))
  return <><section className="stats">{[['Events',events.length],['Pending',pending.length],['Registrations',live.length],['Attended',live.filter(r=>r.attended).length],['Users',users.length],['Average rating',feedback.length?(feedback.reduce((s,f)=>s+f.rating,0)/feedback.length).toFixed(1):'none']].map(([k,v])=><div key={k}><b>{v}</b>{k}</div>)}</section>
    <section><h3>Waiting for approval</h3><Empty list={pending} text="No pending events."/>{pending.map(e=><div className="row" key={e.event_id}><span>{e.title}<br/><small>{e.event_date}, {e.venue_name}</small></span>
      {['approved','rejected'].map(s=><button key={s} onClick={()=>send(`/api/events/${e.event_id}/status`,'POST',{status:s})}>{s==='approved'?'Approve':'Reject'}</button>)}</div>)}</section>
    <section><h3>Registrations per event</h3>{events.map(e=><div key={e.event_id}>{e.title} ({e.status}): {e.registered}<i className="bar" style={{width:`${e.registered/top*100}%`}}/></div>)}</section>
    <details><summary>Users</summary>{users.map(u=><p key={u.user_id}>{u.name}, {u.role}, {u.email}</p>)}</details>
    <details><summary>Clubs and venues</summary>{clubs.map(c=><p key={c.club_id}>{c.club_name}</p>)}{venues.map(v=><p key={v.venue_id}>{v.venue_name}, {v.location}</p>)}</details>
    <details><summary>All registrations</summary>{registrations.map(r=><p key={r.registration_id}>{r.name}: {r.title} ({r.status}{r.attended?', attended':''})</p>)}</details>
    <details><summary>Feedback</summary>{feedback.map(f=><p key={f.feedback_id}>{f.title}: {f.rating} of 5 from {f.name}. {f.comments}</p>)}</details>
    <form onSubmit={submit('/api/notifications')}><input name="message" placeholder="Message to all students" required/><button>Send notification</button></form>{notes}</>
}
