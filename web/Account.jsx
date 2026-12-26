import React, { useState } from 'react'
import { ArrowLeft, CheckCircle2, MapPin, Leaf, LogOut, Eye, EyeOff } from 'lucide-react'
import { api, Panel, cities, options, diets, Select, Allergens } from './ui.jsx'
import { Mark } from './Artwork.jsx'
import { GoogleSignIn } from './GoogleSignIn.jsx'

export function Auth({ close, onLogin, pending, page }) {
  const [linking,setLinking]=useState(false)
  const [signup, setSignup] = useState(page === 'signup')
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  const [show,setShow] = useState(false)
  async function submit(e) {
    e.preventDefault()
    const data = Object.fromEntries(new FormData(e.currentTarget))
    setBusy(true)
    setError('')
    try {
      await api('auth/' + (signup ? 'signup' : 'login'),'POST',data)
      const user = await api('profile')
      if (!user) throw new Error('Session unavailable. Please log in again.')
      onLogin(user)
    } catch (err) { setError(err.message) }
    finally { setBusy(false) }
  }
  const Frame = page ? 'section' : Panel
  return <Frame title={signup ? 'Sign up' : 'Log in'} {...(page ? {className:"accountPaper authPage"} : {close,type:"auth"})}>
    <Mark/>
    <h2>{linking ? 'Connect Google' : signup ? 'Create your account' : 'Welcome back'}</h2>
    {!linking && <p>{pending ? 'Return to ' + pending.name + ' after signing in.' : 'Save your food preferences and pick up your cart on any device.'}</p>}
    <GoogleSignIn busy={busy} setBusy={setBusy} onLogin={onLogin} linking={linking} setLinking={setLinking}/>
    {!linking && <form className="stack" onSubmit={submit}>
      <label>Email address<input type="email" name="email" autoComplete="username" required placeholder="you@example.com"/></label>
      <label>Password<span className="password">
        <input type={show ? 'text' : 'password'} name="password" autoComplete={signup ? 'new-password' : 'current-password'} minLength="10" required placeholder="At least 10 characters"/>
        <button type="button" className="icon" aria-label={show?'Hide password':'Show password'} onClick={()=>setShow(!show)}>{show?<EyeOff/>:<Eye/>}</button>
      </span></label>
      {signup && <small>New profiles start with vegetarian food and a ₹300 budget. Change either in Account.</small>}
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={busy}>{busy?'Please wait…':signup?'Sign up':'Log in'}</button>
      <button type="button" className="link" disabled={busy} onClick={()=>{if(page) {
          const target=signup?'/login':'/signup'
          const origin=new URLSearchParams(location.search).get('return') || (['login','signup'].includes(page)?'':location.pathname)
          location.href=target+(origin?'?return='+encodeURIComponent(origin):'')
        } else setSignup(!signup);setError('')}}>{signup?'Already registered? Log in':'New here? Create account'}</button>
      <button className="back" type="button" onClick={close}><ArrowLeft/>Back to browsing</button>
    </form>}
  </Frame>
}

export function Account({ profile, onSave, logout, email }) {
  const [avoid, setAvoid] = useState(profile.allergens)
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  const [saved,setSaved] = useState('')
  async function submit(e) {
    e.preventDefault()
    const scope = e.currentTarget.dataset.section
    const data = Object.fromEntries(new FormData(e.currentTarget))
    setBusy(true); setSaved(false); setError('')
    try {
      const user = await api('profile','PATCH',{ ...data, ...(scope==='settings' ? {budget:Number(data.budget),allergens:avoid} : {}) })
      onSave(user)
      setSaved(scope)
    } catch (err) { setError(err.message) }
    finally { setBusy(false) }
  }
  return <section className="accountPaper profileWorkspace">
    <h1>My profile</h1>
    {email && <p>{email}</p>}
    <div className="profileForms">
      <form data-section="delivery" onSubmit={submit} onChange={()=>setSaved('')}>
        <fieldset disabled={busy} className="stack">
          <h2><MapPin/>Delivery details</h2>
          <Select label="City" aria-label="City" name="city" required defaultValue={profile.city} placeholder="Choose a city"
            options={options([...new Set([...cities,profile.city].filter(Boolean))])}/>
          <label>Delivery address<textarea rows="2" name="address" maxLength="500" autoComplete="street-address" defaultValue={profile.address} placeholder="House number, street and area"/></label>
          <button className="primary">Save delivery details</button>
          {saved==='delivery' && <p role="status" className="success"><CheckCircle2/>Delivery details saved</p>}
        </fieldset>
      </form>
      <form id="food-settings" data-section="settings" onSubmit={submit} onChange={()=>setSaved('')}>
        <fieldset disabled={busy} className="stack">
          <h2><Leaf/>Food preferences</h2>
          <Select label="Diet" name="diet" options={diets} defaultValue={profile.diet}/>
          <Allergens value={avoid} change={next=>{setSaved('');setAvoid(next)}}/>
          <label>Cart budget (₹)<input name="budget" type="number" min="0" required defaultValue={profile.budget}/></label>
          <button className="primary">Save food settings</button>
          {saved==='settings' && <p role="status" className="success"><CheckCircle2/>Food settings saved</p>}
        </fieldset>
      </form>
    </div>
    {error && <p role="alert">{error}</p>}
    <button type="button" className="back signOut" disabled={busy} onClick={async()=>{
      setBusy(true)
      try { await api('auth/logout','POST'); logout() }
      catch (err) { setError(err.message); setBusy(false) }
    }}><LogOut/>Log out</button>
  </section>
}
