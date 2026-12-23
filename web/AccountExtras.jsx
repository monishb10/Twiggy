import React, {useEffect,useState} from 'react'
import {ArrowRight, MapPin, ShoppingBag, Utensils} from 'lucide-react'
import {api, clean, diets} from './ui.jsx'
import {foodPhoto} from './photos.js'

export function AccountSummary({profile,cart}) {
  return <section className="accountSummary" aria-label="Saved ordering details">
    <h2><Utensils/>Ordering details</h2>
    <dl><dt>Delivery city</dt><dd>{profile.city || 'Choose a city'}</dd>
      <dt>Diet</dt><dd>{diets[profile.diet]}</dd>
      <dt>Allergens to avoid</dt><dd>{profile.allergens.length ? clean(profile.allergens.join(', ')) : 'None saved'}</dd>
      <dt>Cart budget</dt><dd>₹{profile.budget}</dd></dl>
    <a href="/profile"><MapPin/>Manage profile <ArrowRight/></a>
    {cart?.items.length>0 && <a href="/cart"><ShoppingBag/>View cart · ₹{cart.total}<ArrowRight/></a>}
  </section>
}

export function MatchingDishes({city,profile}) {
  const [picks,setPicks]=useState([])
  useEffect(()=>{
    let active=true
    setPicks([])
    api('search?city='+encodeURIComponent(city)).then(({results})=>{
      const selected=[]
      for (const d of results) {
        if (selected.some(p=>p.restaurant_id===d.restaurant_id || p.name===d.name)) continue
        selected.push(d)
        if (selected.length===3) break
      }
      if(active) setPicks(selected)
    }).catch(()=>{if(active)setPicks([])})
    return ()=>{active=false}
  },[city,profile])
  if (!picks.length) return <a className="browseLink" href="/">Explore dishes <ArrowRight/></a>
  return <section className="picks"><div className="spread"><h2>Dishes for you in {city}</h2><a href="/">See all</a></div>
    <div>{picks.map(d=><a key={d.id} href={'/restaurants/'+d.restaurant_id}>
      <img src={foodPhoto(d.name)} alt="" loading="lazy"/><span><strong>{d.name}</strong><small>{d.restaurant}</small></span><b>₹{d.price}</b>
    </a>)}</div>
  </section>
}
