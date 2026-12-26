import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { MapPin, UserRound, ShoppingBag, Search, ArrowLeft, ArrowRight, ChevronDown, X, Star, Store, Utensils, Soup } from 'lucide-react'
import { Account, Auth } from './Account.jsx'
import { Filters, Restaurant, Dish, Cart } from './Shop.jsx'
import { api, Panel, cities, diets } from './ui.jsx'
import { Mark } from './Artwork.jsx'
import {Orders, Checkout} from './Orders.jsx'
import {AccountSummary, MatchingDishes} from './AccountExtras.jsx'
import './style.css'
import { Genie } from './Genie.jsx'
import { FoodQuote } from './FoodQuote.jsx'

const blank = { allergens:[] }
const route = () => {
  const legacy = location.hash.slice(1)
  if (/^(restaurants|menu\/R\d+)$/.test(legacy)) {
    history.replaceState(null,'','/'+legacy.replace('menu/','restaurants/'))
  }
  return location.pathname.replace(/^\/|\/$/g,'').replace(/^restaurants\/(R\d+)$/,'menu/$1')
}
const cityFor = user => cities.find(c=>c.toLowerCase()===user?.profile.city.trim().toLowerCase())
const menuPath = hash => /^menu\/R\d+$/.test(hash)

// Give each restaurant a turn in discovery. Keep full menus in catalogue order.
function mixRestaurants(dishes) {
  const groups = new Map()
  for (const dish of dishes) {
    if (!groups.has(dish.restaurant_id)) groups.set(dish.restaurant_id, [])
    groups.get(dish.restaurant_id).push(dish)
  }
  const mixed = []
  for (let i=0; mixed.length<dishes.length; i++) {
    for (const group of groups.values()) if (group[i]) mixed.push(group[i])
  }
  return mixed
}

function App() {
  const [page,setPage] = useState(route)
  const [user,setUser] = useState(null)
  const [ready,setReady] = useState(false)
  const [notice,setNotice] = useState('')
  const [city,setCity] = useState(cities[0])
  const [query,setQuery] = useState('')
  const [text,setText] = useState('')
  const [filters,setFilters] = useState(blank)
  const [results,setResults] = useState(null)
  const [limit,setLimit] = useState(12)
  const [retry,refresh] = useState(0)
  const [panel,setPanel] = useState('')
  const [pending,setPending] = useState(null)
  const [cart,setCart] = useState(null)
  const [loadError,setLoadError] = useState('')
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState(null)
  const version = useRef(0)
  const heading = useRef(null)
  const restoreScroll = useRef(null)
  const menu = menuPath(page)
  const directory = page === 'restaurants'
  const browse = !page || menu || directory
  const authPage = ['login','signup'].includes(page)
  const privatePage = ['genie','profile','settings','cart','orders'].includes(page) || page.startsWith('orders/')
  useEffect(()=>{
    if (!ready) return
    let destination
    if (!user && privatePage) destination='/login?return='+encodeURIComponent('/'+page)
    if (user && authPage) {
      const back=new URLSearchParams(location.search).get('return') || ''
      destination=/^\/(genie|settings|profile|cart|orders(?:\/[a-f0-9-]+)?)$/.test(back)?back:'/profile'
    }
    if (destination) {
      history.replaceState(null,'',destination)
      window.dispatchEvent(new PopStateEvent('popstate'))
    }
  },[ready,user,page,privatePage,authPage])
  useEffect(()=>{
    if (user && page==='settings') document.getElementById('food-settings')?.scrollIntoView({block:'start'})
  },[page,user?.id])
  const [sort,setSort] = useState('Featured')
  const [onlyOpen,setOnlyOpen] = useState(false)
  const [cuisine,setCuisine] = useState('')
  const profile = user?.profile
  const count = cart?.items.reduce((n,i)=>n+i.quantity,0) || 0
  const close = () => { setPanel(''); setPending(null) }
  const account = () => user ? go('settings') : setPanel('auth')

  function session(next) {
    version.current++
    setCart(null); setUser(next); setError(null); setNotice(''); setLoadError('')
    if (cityFor(next) && !pending) setCity(cityFor(next))
  }
  useEffect(()=>{
    api('profile').then(session).catch(()=>setNotice('Could not restore your session. Log in to access your saved preferences.')).finally(()=>setReady(true))
    function navigate() {
      setPage(route()); setError(null); close()
      restoreScroll.current=history.state?.scrollY ?? null
      if (restoreScroll.current===null) window.scrollTo(0,0)
      heading.current?.focus({preventScroll:true})
    }
    function follow(e) {
      const link=e.target.closest('a[href]')
      if (!link || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || link.target || link.origin!==location.origin || link.hash) return
      e.preventDefault()
      history.replaceState({...history.state,scrollY:window.scrollY,visible:document.querySelectorAll('.results .grid > *').length},'')
      history.pushState(null,'',link.pathname+link.search)
      navigate()
    }
    document.addEventListener('click',follow)
    window.addEventListener('popstate',navigate)
    window.addEventListener('hashchange',navigate)
    return ()=>{document.removeEventListener('click',follow);window.removeEventListener('popstate',navigate);window.removeEventListener('hashchange',navigate)}
  },[])

  function reload() {
    const current = ++version.current
    setLoadError('')
    api('cart').then(data=>{if (current===version.current) setCart(data)})
      .catch(err=>{if (current===version.current) setLoadError(err.message)})
  }
  useEffect(()=>{if(user) reload()},[user])

  const params = new URLSearchParams({...filters,city,q:query})
  const url = menu ? 'restaurants/'+page.split('/')[1]+'/menu?eta=1'
    : directory ? 'restaurants?covers=1&city='+encodeURIComponent(city)
    : (user?'search?':'discover?')+params
  useEffect(()=>{
    if (!ready || !browse) return
    let active = true
    setResults(null); setLimit(Math.max(12,history.state?.visible || 0))
    api(url).then(data=>{
      if (!active) return
      if (data.restaurant) setCity(data.restaurant.city)
      if (data.results) data.results = mixRestaurants(data.results)
      setResults({url,data})
    }).catch(err=>{
      if (!active) return
      if (err.status===401) {session(null);setNotice('Session expired. Log in again.')}
      else setResults({url,error:err.message})
    })
    return ()=>{active=false}
  },[ready,browse,url,user,retry])

  const data = results?.url===url ? results.data : null
  useEffect(()=>{
    if (data && restoreScroll.current!==null) {window.scrollTo(0,restoreScroll.current);restoreScroll.current=null}
  },[data])
  const place = data?.restaurant
  const items = directory ? data?.filter(r=>(!onlyOpen || r.is_open) && (!cuisine || r.cuisine===cuisine) && (r.name+' '+r.cuisine).toLowerCase().includes(query.toLowerCase())).sort((a,b)=>sort==='Rating'?b.rating-a.rating:sort==='Name'?a.name.localeCompare(b.name):0)
    : menu ? data?.dishes : data?.results
  function go(hash='') {
    if (hash===page) window.scrollTo(0,0)
    else {history.pushState(null,'','/'+hash.replace(/^menu\//,'restaurants/'));window.dispatchEvent(new PopStateEvent('popstate'))}
  }
  function reset() {
    setText('');setQuery('');setFilters(blank);setLimit(12);setOnlyOpen(false);setCuisine('');setSort('Featured')
  }
  async function change(d, quantity) {
    if (!user) {setPending(d);setPanel('auth');return}
    const exists = cart?.items.some(i=>i.id===d.id)
    const method = !quantity?'DELETE':exists?'PUT':'POST'
    const extra = menu || method!=='POST' ? {} : {diet:filters.diet,allergens:filters.allergens}
    const current = ++version.current
    setBusy(true);setError(null)
    try {
      const saved = await api('cart',method,{dish_id:d.id,quantity,...extra})
      if (current!==version.current) return
      setCart(saved)
      if (panel==='return') {setPending(null);setPanel('cart')}
    } catch (err) {
      if (current!==version.current) return
      if (err.status===401) {session(null);setPending(d.restaurant_id?d:null);setPanel('auth')}
      else {setError({id:d.id,message:err.message});reload()}
    } finally {setBusy(false)}
  }
  const shop = {cart,change,busy:busy || !ready || (!!user&&!cart),loadError,error,reload}
  const cartProps = {shop,user,account}
  const showCart = ()=>go('cart')

  return <>
    <a className="skip" href="#content" onClick={e=>{e.preventDefault();heading.current.focus()}}>Skip to content</a>
    <header><nav className="shell">
      <button className="brand" aria-label="Twiggy Genie home" onClick={()=>{reset();go()}}><Mark/><span>Twiggy <em>Genie</em></span></button>
      <label className="city"><MapPin/>{city}<ChevronDown/>
        <select aria-label="Browse city" value={city} onChange={e=>{setCity(e.target.value);if(menu)go()}}>
          {cities.map(c=><option key={c}>{c}</option>)}
        </select>
      </label>
      <div className="navPages">
        <a aria-current={page==='genie'?'page':undefined} href="/genie">Genie</a>
        <a aria-current={!page?'page':undefined} href="/">Discover</a><a aria-current={directory||menu?'page':undefined} href="/restaurants">Restaurants</a>
        <a aria-current={page.startsWith('orders')?'page':undefined} href="/orders">Orders</a>
      </div>
      <button className="login" aria-label={user?'My account':'Log in'} onClick={()=>go(user?'profile':'login')} disabled={!ready}><UserRound/><span>{user?'Account':'Log in'}</span></button>
      <button className="basket" aria-label={'Cart, '+count+' items'} onClick={showCart}><ShoppingBag/><span>Cart</span><b>{count}</b></button>
    </nav></header>

    <main className="shell" id="content" ref={heading} tabIndex="-1">
      {notice && <p role="alert">{notice}</p>}
      {!browse ? <div className={'accountScene '+(!user?'guestScene':'')}>
        {!ready ? <p role="status">Loading account…</p>
        : !user ? <div className="quoteAuth"><Auth key={page} page={page==='signup'?'signup':'login'} close={()=>go()} onLogin={session}/>
          <FoodQuote key={page} page={page} poster/>
        </div>
        : page==='genie' ? <Genie key={user.id} city={city} cart={cart} updateCart={data=>{version.current++;setCart(data)}} reload={reload}/>
        : <div className="workspaceGrid">
          <div className="accountRail">
            <div className="accountLinks">{[['profile','My profile'],['settings','Food preferences'],['orders','Order history'],['cart','Cart']].map(([path,label])=>
              <a key={path} aria-current={page.split('/')[0]===path?'page':undefined} href={'/'+path}>{label}</a>)}</div>
            <AccountSummary profile={profile} cart={cart}/>
          </div>
          {page==='cart' ? <section className="accountPaper"><Cart {...cartProps}/><Checkout cart={cart} placed={id=>{reload();go('orders/'+id)}}/>
            {cart && !cart.items.length && <MatchingDishes city={profile.city||city} profile={profile}/>}</section>
          : page==='orders' || page.startsWith('orders/') ? <Orders key={page} id={page.split('/')[1]} emptySuggestions={<MatchingDishes city={profile.city||city} profile={profile}/>}/>
          : ['profile','settings','login','signup'].includes(page) ? <Account key={user.id} profile={profile} email={user.email} onSave={session} logout={()=>{session(null);go('login')}}/>
          : <section className="accountPaper"><h1>Page unavailable</h1><a href="/">Discover dishes</a></section>}
        </div>}
      {user && ['profile','settings','cart','orders'].includes(page.split('/')[0]) &&
        <FoodQuote page={page.split('/')[0]}/>}
      </div> : <>
      <div className="browsePaper">
      {menu ? <>
        <button className="back menuBack" onClick={()=>go('restaurants')}><ArrowLeft/>Restaurants in {city}</button>
        {place && <section className="menuHead">
          <div><h1>{place.name}</h1><p>{place.cuisine} · {place.city}</p></div>
          <span className="rating"><Star/>{place.rating.toFixed(1)}</span>
          <strong className={place.is_open?'open':''}>{place.is_open?'Open now':'Closed'}</strong>
        </section>}
      </> : <>
        <section className="hero">
          <img className="heroFood" src="/food/mysore-masala-dosa.webp" alt=""/>
          <div className="intro">
            <h1>{directory?'Find restaurants':'Find dishes'}<span aria-hidden="true">.</span></h1>
            <p>{directory?'Explore every menu in '+city+'.':'Discover what’s cooking in '+city+'.'}</p>
            <form role="search" onSubmit={e=>{e.preventDefault();setQuery(text.trim());setLimit(12);document.getElementById('matches').focus()}}>
              <Search/><input type="search" value={text} aria-label={directory?'Restaurant or cuisine':'Dish or restaurant'} placeholder={directory?'Restaurant or cuisine':'Search dishes or restaurants'} onChange={e=>setText(e.target.value)}/>
              {(text||query) && <button className="icon" aria-label="Clear search text" type="button" onClick={()=>{setText('');setQuery('')}}><X/></button>}
              <button className="primary" aria-label="Search"><span>Search</span><ArrowRight/></button>
            </form>
          </div>
        </section>
        <div className="tabs">
          <button aria-pressed={!directory} onClick={()=>{if(directory){reset();go()}}}><Utensils/>Dishes</button>
          <button aria-pressed={directory} onClick={()=>{if(!directory){reset();go('restaurants')}}}><Store/>Restaurants</button>
        </div>
        {!directory && <Filters value={filters} set={setFilters} profile={profile} account={account}/>}
      </>}

      {directory && <div className="directoryControls"><label>Sort <select value={sort} onChange={e=>setSort(e.target.value)}>{['Featured','Rating','Name'].map(s=><option key={s}>{s}</option>)}</select></label>
        <label>Cuisine <select value={cuisine} onChange={e=>setCuisine(e.target.value)}><option value="">All cuisines</option>{[...new Set((data || []).map(r=>r.cuisine))].sort().map(c=><option key={c}>{c}</option>)}</select></label>
        <label><input type="checkbox" checked={onlyOpen} onChange={e=>setOnlyOpen(e.target.checked)}/> Open now</label></div>}
      </div>
      <div className={directory?'directoryLayout':'layout'}>
        <section className="results">
          <div className="resultsTop">
            <h2 id="matches" tabIndex="-1">{menu?'Menu':query?'Results for “'+query+'”':directory?'Restaurants in '+city:profile?'Dishes for you':'Explore dishes'}
              {items && <small>{items.length}</small>}</h2>
            <FoodQuote page={menu?'menu':directory?'restaurants':'discover'}/>
          </div>
          {results?.url===url && results.error ? <p role="alert">{results.error} <button className="link" onClick={()=>refresh(retry+1)}>Retry</button></p>
          : !items ? <p role="status">Loading…</p>
          : !items.length ? <div className="empty noResults"><Soup/><h3>No matches in {city}</h3>
            <p>Try a different name{!directory && ' or clear the search filters'}. {profile&&!directory && 'Your saved preferences will still apply.'}</p>
            <button className="primary" onClick={reset}>Clear search</button></div>
          : <>
            <div className="grid">{items.slice(0,menu ? items.length : limit).map(i=>directory ?
              <Restaurant r={i} key={i.id}/> : <Dish key={i.id} d={i} shop={shop} menu={menu} closed={menu&&!place.is_open}/>)}</div>
            {!menu && limit<items.length && <button className="more" onClick={()=>setLimit(limit+12)}>Show more {directory?'restaurants':'dishes'}<ChevronDown/></button>}
            {!directory && <p className="foot">City estimates include prep and travel to a city reference point. Please provide a delivery location for address-specific timing.</p>}
          </>}
        </section>
        {!directory && <aside><Cart {...cartProps}/>{count>0 && <a className="primary cartPageLink" href="/cart">Review cart <ArrowRight/></a>}</aside>}
      </div>
      </>}
    </main>
    {browse && user && count>0 && <button className="mobileCart" onClick={showCart}><ShoppingBag/>{count} {count===1?'item':'items'} · ₹{cart.total}<strong>View cart</strong><ArrowRight/></button>}
    <div className="sr" role="status">{cart && count+(count===1?' item':' items')+' in cart, ₹'+cart.total}</div>
    {panel==='auth' && <Auth pending={pending} close={close} onLogin={next=>{session(next);setPanel(pending?'return':'')}}/>}
    {panel==='cart' && <Panel title="Your cart" type="drawer" close={close}><Cart {...cartProps} close={close}/></Panel>}
    {panel==='return' && pending && <Panel close={close} title="Your selection">
      <h2>Your selection</h2><p>{diets[profile.diet]} · ₹{profile.budget} budget</p>
      <Dish d={pending} shop={shop}/>
      {loadError && <p role="alert">{loadError} <button className="link" onClick={reload}>Retry</button></p>}
      <button className="back" onClick={close}><ArrowLeft/>Back to browsing</button>
    </Panel>}
  </>
}
createRoot(document.getElementById('root')).render(<App />)
