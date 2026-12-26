import React, {useEffect, useState} from 'react'
import {ArrowRight, Clock3, MapPin, Pencil, Phone} from 'lucide-react'
import {api, Panel} from './ui.jsx'
import './delivery.css'

// Address and phone stay in the private profile API, outside chat messages.
export function DeliveryPanel({city, close, saved}) {
  const [user,setUser]=useState(null)
  const [saving,setSaving]=useState(false)
  const [error,setError]=useState('')
  const [attempt,retry]=useState(0)
  useEffect(()=>{
    let active=true
    api('profile').then(value=>{
      if (!active) return
      if (value) setUser(value)
      else setError('Your session expired. Sign in again to continue.')
    }).catch(e=>{if (active) setError(e.message)})
    return ()=>{active=false}
  },[attempt])
  async function submit(event) {
    event.preventDefault()
    if (saving) return
    const fields=new FormData(event.currentTarget)
    const address=fields.get('address').trim()
    const mobile=fields.get('mobile').trim()
    if (!address) return setError('Enter your house number, street and area.')
    if (!/^(?:\+?91)?[6-9]\d{9}$/.test(mobile.replace(/[() -]/g,'')))
      return setError('Enter a valid 10-digit Indian mobile number.')
    setSaving(true)
    setError('')
    try {
      const next=await api('profile','PATCH',{delivery:{city,address,mobile}})
      saved(next)
    } catch (e) {setError(e.message);setSaving(false)}
  }
  const differentCity=user?.profile.city && user.profile.city!==city
  const address=differentCity?'':user?.profile.address||''
  return <Panel title="Delivery details" type="deliveryPanel" close={()=>{if(!saving)close()}}>
    <div className="deliveryIcon"><MapPin aria-hidden="true"/></div>
    <h2>Delivery details</h2>
    <p>Save your address and mobile number to your profile. You’ll review the order before it’s placed.</p>
    {!user && !error && <p role="status">Loading your details…</p>}
    {user && <form onSubmit={submit}>
      <fieldset className="stack" disabled={saving}>
        <div className="deliveryLocation"><MapPin aria-hidden="true"/>Delivering in <strong>{city}</strong></div>
        {differentCity && <small>Your saved address is in {user.profile.city}. Saving here will replace it with your {city} address.</small>}
        <label>Delivery address
          <textarea required name="address" maxLength={500} rows="3" autoComplete="street-address"
            placeholder="Flat or house number, street and area" defaultValue={address}
            autoFocus={!address || !!user.mobile}/>
        </label>
        <label>Mobile number
          <span className="deliveryPhone"><span>+91</span>
            <input required type="tel" inputMode="tel" autoComplete="tel-national" name="mobile" maxLength={20}
              placeholder="10-digit mobile number" defaultValue={user.mobile?.replace(/^\+91/,'')||''}
              autoFocus={!!address && !user.mobile}/>
          </span>
        </label>
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={saving}>{saving?'Saving…':'Save and review order'}<ArrowRight/></button>
        <button type="button" className="link" onClick={close}>Cancel</button>
      </fieldset>
    </form>}
    {!user && error && <><p role="alert">{error}</p>
      <button className="link" onClick={()=>{setError('');retry(n=>n+1)}}>Try again</button></>}
  </Panel>
}

const ist={timeZone:'Asia/Kolkata'}
const time=new Intl.DateTimeFormat('en-IN',{...ist,hour:'numeric',minute:'2-digit',hour12:true})
const day=new Intl.DateTimeFormat('en-IN',{...ist,day:'numeric',month:'short',year:'numeric'})

export function DeliverySummary({delivery, status, edit}) {
  if (!delivery) return null
  const {address,city,mobile_last4,eta_minutes,expected_at}=delivery
  const cancelled=status==='CANCELLED'
  const delivered=status==='DELIVERED'
  const date=expected_at && new Date(expected_at)
  return <section aria-label="Delivery information" className="deliverySummary">
    <div className="deliveryBlock">
      <div className="deliveryIcon"><MapPin aria-hidden="true"/></div>
      <div>
        <h3>Delivery address</h3>
        <p>{address}, {city}</p>
        <small><Phone aria-hidden="true"/>+91 •••••• {mobile_last4}</small>
      </div>
      {edit && <button className="link" onClick={edit} aria-label="Edit delivery details"><Pencil/>Edit</button>}
    </div>
    <div className="deliveryBlock">
      <div className="deliveryIcon"><Clock3 aria-hidden="true"/></div>
      <div>
        <h3>{cancelled?'Delivery cancelled':delivered?'Original estimate':'Expected delivery'}</h3>
        {cancelled ? <p>No delivery scheduled</p> : date ?
          <><time dateTime={expected_at}>{time.format(date)} IST</time>
          <small>{day.format(date)} · {eta_minutes} min city estimate</small></> :
          <><strong>About {eta_minutes} min</strong><small>City estimate from placement</small></>}
      </div>
    </div>
  </section>
}
