import React, {useState} from 'react'

export default function Login({portal,current,onLogin}){
  const [show,setShow]=useState(false), [error,setError]=useState(''), [busy,setBusy]=useState(false)
  const submit=async e=>{
    e.preventDefault(); const f=new FormData(e.target); setBusy(true); setError('')
    try{ await onLogin({email:f.get('email'),password:f.get('password'),remember:f.has('remember'),portal}) }
    catch(x){ setError(x.message); setBusy(false) }
  }
  return <form className="login" onSubmit={submit}>
    <h3>{portal[0].toUpperCase()+portal.slice(1)} login</h3>
    {current&&<p>You’re signed in as {current.name}. Logging in here switches accounts.</p>}
    <label>Email<input name="email" type="email" autoComplete="username" required/></label>
    <label>Password<span className="pw"><input name="password" type={show?'text':'password'} autoComplete="current-password" required/>
      <button type="button" aria-pressed={show} onClick={()=>setShow(!show)}>{show?'Hide':'Show'}</button></span></label>
    <label className="check"><input type="checkbox" name="remember"/> Remember me</label>
    {error&&<p role="alert">{error}</p>}
    <button className="go" disabled={busy}>{busy?'Signing in…':'Log in'}</button>
  </form>
}
