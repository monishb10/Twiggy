import React, {useState} from 'react'
import {Pencil,Phone,CheckCircle2} from 'lucide-react'
import {api,Panel} from './ui.jsx'

export function ContactCard({user,onSave}) {
  const [editing,setEditing]=useState(false)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const name=user.display_name || user.email?.split('@')[0] || 'Twiggy customer'
  const initials=name.split(/\s+/).slice(0,2).map(word=>Array.from(word)[0]).join('').toUpperCase()
  const close=()=>{if(!busy){setError('');setEditing(false)}}
  async function save(event) {
    event.preventDefault()
    const contact=Object.fromEntries(new FormData(event.currentTarget))
    setBusy(true)
    setError('')
    try {
      const updated=await api('profile','PATCH',{contact})
      onSave(updated)
      setEditing(false)
    } catch (e) {setError(e.message)}
    finally {setBusy(false)}
  }
  return <section className="profileContact" aria-label="Contact details">
    <div className="spread">
      <span className="contactInitials" aria-hidden="true">{initials}</span>
      <button className="icon" aria-label="Edit contact details" title="Edit contact details" onClick={()=>setEditing(true)}><Pencil/></button>
    </div>
    <h2>{name}</h2>
    {user.mobile ? <p><Phone/>{user.mobile.slice(0,3)} {user.mobile.slice(3)}</p>
      : <button className="link" onClick={()=>setEditing(true)}><Phone/>Add mobile number</button>}
    {user.google_linked && <small><CheckCircle2/>Google connected</small>}
    {editing && <Panel title="Edit contact details" close={close}>
      <h2>Contact details</h2>
      <p>Use the mobile number where you can be reached for delivery.</p>
      <form className="stack" onSubmit={save}>
        <label>Name<input data-focus="true" autoComplete="name" name="name" maxLength={80}
          defaultValue={user.display_name||''} placeholder="Your name"/></label>
        <label>Mobile number (optional)<input type="tel" autoComplete="tel" name="mobile"
          defaultValue={user.mobile||''} placeholder="+91 98765 43210" maxLength={20}/></label>
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={busy}>{busy?'Saving…':'Save contact details'}</button>
      </form>
    </Panel>}
  </section>
}
