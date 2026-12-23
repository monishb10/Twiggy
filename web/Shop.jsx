import React, { useEffect, useState } from 'react'

const cities = ['Bengaluru','Mumbai','Delhi','Hyderabad','Pune','Chennai']
const cuisines = ['South Indian','Chinese','Biryani','Street Food','Healthy','Desserts','North Indian','Seafood']

export default function Shop({ profile, request }) {
  const [cart, setCart] = useState(null)
  const [search, setSearch] = useState(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [limit, setLimit] = useState(8)
  const city = cities.find(c => c.toLowerCase() === profile.city.trim().toLowerCase())

  async function run(action) {
    setBusy(true)
    setNotice('')
    try { await action() }
    catch (err) { setNotice(err.message) }
    finally { setBusy(false) }
  }

  useEffect(() => { run(async () => setCart(await request('cart'))) }, [])

  function find(event) {
    event.preventDefault()
    const filters = Object.fromEntries(new FormData(event.currentTarget))
    const allergens = filters.allergens.split(',').map(a => a.trim()).filter(Boolean)
    setSearch(null)
    setLimit(8)
    run(async () => {
      const data = await request('search?' + new URLSearchParams(filters))
      setSearch({ ...data, city: filters.city, extra: { diet: filters.diet, allergens } })
    })
  }

  function change(method, dish_id, quantity, extra = {}) {
    run(async () => {
      const updated = await request('cart', method, { dish_id, quantity, ...extra })
      setCart(updated)
      setNotice('Cart updated · ₹' + updated.total)
    })
  }

  return <div className="shop">
    <div className="account">
      <h2>Find dishes</h2>
      <p>Saved · {profile.diet} · Allergens to avoid: {profile.allergens.join(', ') || 'none saved'} · ₹{profile.budget} cart budget</p>
      <form onSubmit={find} onChange={() => { setSearch(null); setNotice('') }}>
        <fieldset disabled={busy}>
          <label>Dish or restaurant<input name="q" placeholder="Try dosa" /></label>
          <label>City<select name="city" defaultValue={city || ''} required>
            <option value="">Choose city</option>{cities.map(c => <option key={c}>{c}</option>)}
          </select></label>
          <label>Cuisine<select name="cuisine"><option value="">All cuisines</option>
            {cuisines.map(c => <option key={c}>{c}</option>)}</select></label>
          <label>Extra diet restriction<select name="diet"><option value="">Saved diet only</option>
            {['veg','jain','eggetarian'].map(d => <option key={d}>{d}</option>)}</select></label>
          <label>Also avoid<input name="allergens" placeholder="peanut, dairy" /></label>
          <label>Spice level<select name="spice_level"><option value="">Any</option>
            {[0,1,2,3,4,5].map(n => <option key={n}>{n}</option>)}</select></label>
          <label>Max price (₹)<input type="number" min="0" name="max_price" placeholder={String(profile.budget)} /></label>
          <label>Min dish rating<input type="number" min="0" max="5" step="0.1" name="min_rating" /></label>
          <label>Max ETA (min)<input type="number" min="0" name="max_eta" /></label>
          <div><button>Search dishes</button></div>
        </fieldset>
      </form>
    </div>
    <div className="account">
      <div className="row"><h2>Your cart</h2>{cart && <strong>₹{cart.total} / ₹{cart.budget}</strong>}</div>
      {cart?.items.length === 0 && <p>Your cart is empty.</p>}
      {cart?.items.map(i => <div className="cartLine" key={i.id}>
        <div><b className="itemName">{i.name}</b><p>{i.restaurant} · ₹{i.price} each</p></div>
        <div>
          <button aria-label={'Decrease ' + i.name} disabled={busy || i.quantity === 1} onClick={() => change('PUT', i.id, i.quantity - 1)}>−</button>
          {' '}{i.quantity}{' '}
          <button aria-label={'Increase ' + i.name} disabled={busy} onClick={() => change('PUT', i.id, i.quantity + 1)}>+</button>
          {' '}<button type="button" disabled={busy} onClick={() => change('DELETE', i.id)}>Remove</button>
        </div>
      </div>)}
      {cart?.warning && <p role="alert">{cart.warning}</p>}
    </div>
    <div className="feedback" role="status">{busy ? 'Working…' : notice}</div>
    {search && <>
      <h2>{search.city} · {search.results.length} matches</h2>
      <p className="hint">{search.eta_basis}</p>
      {!search.results.length && <p className="hint">No dishes match these preferences and filters.</p>}
      <div className="grid">{search.results.slice(0,limit).map(d => <article key={d.id}>
        <p>{d.restaurant} · {d.cuisine}</p>
        <div className="row"><h3>{d.name}</h3><strong>₹{d.price}</strong></div>
        <p>{d.veg_type}{d.jain_friendly && ' · Jain friendly'} · Spice {d.spice_level}/5 · ★ {d.rating}</p>
        <p>{d.allergens.length ? 'Allergens: ' + d.allergens.join(', ').replaceAll('_',' ') : 'No allergens listed.'}</p>
        <p>City estimate · ~{d.eta_minutes} min</p>
        <button disabled={busy} onClick={() => change('POST', d.id, 1, search.extra)}>Add to cart</button>
      </article>)}</div>
      {search.results.length > limit && <button onClick={() => setLimit(limit + 8)}>Show more dishes</button>}
    </>}
    <h2>Public menu</h2>
  </div>
}
