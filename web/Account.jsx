import React, { useState } from 'react'
import { ArrowLeft, CheckCircle2, MapPin, Leaf, LogOut } from 'lucide-react'
import { api, cities, options, diets, Select, Allergens } from './ui.jsx'
import { Mark } from './Artwork.jsx'
import { GoogleSignIn } from './GoogleSignIn.jsx'

export function Auth({onLogin}) {
  return <section className="accountPaper authPage">
    <a className="authBack" href="/" aria-label="Back to Get Started"><ArrowLeft aria-hidden="true"/>Back</a>
    <div className="brand"><Mark/><span>Twiggy <em>Genie</em></span></div>
    <h1>Welcome to Twiggy<span>.</span></h1>
    <p>Sign in to find your next meal, see your orders and pick up where you left off.</p>
    <GoogleSignIn onLogin={onLogin}/>
    <small>New here? Your first sign-in creates your account.</small>
  </section>
}

export function Account({ profile, onSave, logout, email }) {
  const [destination,setDestination]=useState(profile.city)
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
          <Select label="City" aria-label="City" name="city" required value={destination} onChange={e=>setDestination(e.target.value)} placeholder="Choose a city"
            options={options([...new Set([...cities,profile.city].filter(Boolean))])}/>
          <label>Delivery address<textarea key={destination} rows="2" name="address" maxLength="500" autoComplete="street-address" defaultValue={destination===profile.city?profile.address:''} placeholder="House number, street and area"/></label>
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
