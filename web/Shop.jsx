import React, {useState} from 'react'
import { Plus, Minus, Trash2, Clock3, Star, Flame, ShoppingBag, ArrowRight, ChevronDown, SlidersHorizontal, X, Store, Utensils, Leaf, Wallet, ShieldCheck } from 'lucide-react'
import {Panel, Select, Allergens, clean, names, diets, options, cuisines} from './ui.jsx'
import {foodPhoto} from './photos.js'
import {EmptyBag} from './Artwork.jsx'

const controls = [
  ['diet','Diet',Leaf,{veg:'Vegetarian', jain:'Jain', eggetarian:'Eggetarian'}],
  ['cuisine','Cuisine',Utensils,options(cuisines)],
  ['spice_level','Spice',Flame,options(['0','1','2','3','4','5'])],
  ['max_price','Max price',Wallet],
  ['min_rating','Min rating',Star],
  ['max_eta','Max ETA',Clock3]
]
const labels = {spice_level:'Spice ',max_price:'Up to ₹',max_eta:'Up to ',min_rating:'Rating '}
const suffix = {min_rating:'+',max_eta:' min'}
function FilterForm({initial,apply,close,focus}) {
  const [draft,set] = useState(initial)
  return <Panel title="Search filters" close={close} type="drawer">
    <h2>Search filters</h2>
    <p>For this search only. Saved restrictions still apply.</p>
    <form className="stack" onSubmit={e=>{e.preventDefault(); apply(draft);close()}}>
      {controls.map(([key,label,,values])=>{
        const props = {'data-focus':focus===key,value:draft[key] || '',onChange:e=>set({...draft,[key]:e.target.value})}
        return values ? <Select key={key} label={label} placeholder="Any" options={values} {...props}/> :
          <label key={key}>{label} {key==='max_price'?'(₹)':key==='min_rating'?'(out of 5)':'(minutes)'}
            <input type="number" placeholder="Any" min="0" max={key==='min_rating'?5:undefined} step={key==='min_rating'?0.1:1} {...props}/>
          </label>
      })}
      <Allergens focus={focus==='allergens'} value={draft.allergens} change={allergens=>set({...draft,allergens})}/>
      <div className="actions"><button type="button" className="link" onClick={()=>set({allergens:[]})}>Reset</button><button className="primary">Apply filters</button></div>
    </form>
  </Panel>
}

export function Filters({value,set,profile,account}) {
  const [open,toggle] = useState(false)
  const active = controls.filter(([key])=>value[key])
  const count = active.length + value.allergens.length
  return <div className="filterArea">
    {profile && <div className="saved"><ShieldCheck/> Saved · {profile.city && profile.city+' · '}{diets[profile.diet]} · ₹{profile.budget} budget{profile.allergens.length ? ' · Avoid '+clean(profile.allergens.join(', ')) : ' · No allergens saved'} <button className="link" onClick={account}>Edit</button></div>}
    <div className="wrap filters">
      <button className="chip filterButton" onClick={()=>toggle(true)}><SlidersHorizontal/>Filters{count ? ' ('+count+')':''}</button>
      {controls.filter(([key])=>!value[key]).map(([key,label,Icon,values])=>
        values ? <label key={key} className="chip quick"><Icon/>{label}<ChevronDown/>
          <select aria-label={label+' for this search'} value="" onChange={e=>set({...value,[key]:e.target.value})}>
            <option value="">Any {label.toLowerCase()}</option>
            {Object.entries(values).map(([v,l])=><option key={v} value={v}>{l}</option>)}
          </select></label> : <button key={key} className="chip quick" onClick={()=>toggle(key)}><Icon/>{label}<ChevronDown/></button>)}
      {!value.allergens.length && <button className="chip quick" onClick={()=>toggle('allergens')}>Allergens<ChevronDown/></button>}
      {!count && <span className="scope">This search only</span>}
      {count>0 && <button className="link" onClick={()=>set({allergens:[]})}>Clear filters</button>}
    </div>
    {count>0 && <div className="wrap applied"><small>This search</small>
      {active.map(([key,, ,values])=><button key={key} className="chip active" onClick={()=>set({...value,[key]:''})}>
        {labels[key]}{values?.[value[key]] || value[key]}{suffix[key]}<X/></button>)}
      {value.allergens.map(a=><button key={a} className="chip active" onClick={()=>set({...value,allergens:value.allergens.filter(x=>x!==a)})}>No {clean(a)}<X/></button>)}
    </div>}
    {open && <FilterForm initial={value} focus={open} apply={set} close={()=>toggle(false)}/>}
  </div>
}

function Steps({item,change,busy}) {
  return <div className="steps">
    <button disabled={busy} aria-label={'Decrease '+item.name} onClick={()=>change(item,item.quantity-1)}><Minus/></button>
    <strong>{item.quantity}</strong>
    <button disabled={busy} aria-label={'Increase '+item.name} onClick={()=>change(item,item.quantity+1)}><Plus/></button>
  </div>
}

export function Dish({d,shop,menu=false,closed=false}) {
  const item = shop.cart?.items.find(i=>i.id===d.id)
  return <article className="dish">
    <img className="dishPhoto" loading="lazy" src={foodPhoto(d.name)} alt=""/>
    <div className="spread"><span className={'diet '+d.veg_type}><i/>{names[d.veg_type]}{d.jain_friendly?' · Jain friendly':''}</span>
      <span className="rating"><Star/>{d.rating.toFixed(1)}</span></div>
    <h3>{d.name}</h3>
    {!menu && <a className="place" href={'/restaurants/'+d.restaurant_id}><Store/>{d.restaurant}<ArrowRight/></a>}
    <div className="facts"><span><Flame/>Spice {d.spice_level}/5</span>
      {!closed && <span><Clock3/>{d.eta_minutes} min · City estimate</span>}</div>
    <p className="allergy">{d.allergens.length ? 'Allergens: '+clean(d.allergens.join(', ')) : 'No allergens listed.'}</p>
    <div className="spread price"><strong>₹{d.price}</strong>
      {closed ? <small>Closed</small> : item ? <Steps item={item} {...shop}/> :
      <button className="add" disabled={shop.busy} aria-label={'Add '+d.name+' to cart'} onClick={()=>shop.change(d,1)}>Add <Plus/></button>}
    </div>
    {shop.error?.id===d.id && <p role="alert">{shop.error.message}</p>}
  </article>
}

export function Restaurant({r}) {
  return <a className="restaurant" href={'/restaurants/'+r.id}>
    <img className="restaurantPhoto" loading="lazy" src={foodPhoto(r.cover_dish)} alt={r.cover_dish}/>
    <div className="spread"><span className="rating"><Star/>{r.rating.toFixed(1)}</span><span className={r.is_open?'open':''}>{r.is_open?'Open now':'Closed'}</span></div>
    <h3>{r.name}</h3><div className="spread"><span>{r.cuisine} · {r.city}</span><ArrowRight/></div>
  </a>
}

export function Cart({shop, user, account, close, standalone=false}) {
  const {cart, change, error, busy} = shop
  const remaining = cart && cart.budget-cart.total
  return <div className="cart">
    {!standalone && <h2><ShoppingBag/>Your cart</h2>}
    {shop.loadError ? <p role="alert">{shop.loadError} <button className="link" onClick={shop.reload}>Retry</button></p>
    : user && !cart ? <p>Loading cart…</p>
    : !cart?.items.length ? <div className="empty">
      <EmptyBag/><h3>Your cart is empty</h3><p>Add a dish to see it here.</p>
      {standalone && <a className="primary" href="/">Find dishes <ArrowRight/></a>}
      {!user && <button className="link" onClick={account}>Log in to view saved cart <ArrowRight/></button>}
      {close && <button className="primary" onClick={close}>Back to browsing</button>}
    </div> : <>
      {cart.items.map(item=><div className="line" key={item.id}>
        <img className="cartPhoto" loading="lazy" src={foodPhoto(item.name)} alt=""/>
        <div className="spread"><strong>{item.name}</strong><b>₹{item.price*item.quantity}</b></div>
        <small>{item.restaurant} · ₹{item.price} each</small>
        <div className="spread"><Steps item={item} change={change} busy={busy}/>
          <button className="remove" disabled={busy} onClick={()=>change(item,0)}><Trash2/>Remove</button></div>
        {error?.id===item.id && <p role="alert">{error.message}</p>}
      </div>)}
      <div className="spread total"><strong>Total</strong><strong>₹{cart.total}</strong></div>
      {cart.warning && <p role="alert">{cart.warning}</p>}
    </>}
    {cart && <div className="budget"><div className="spread"><strong>₹{Math.abs(remaining)} {remaining<0?'over budget':'left'}</strong>
      {!standalone && <button className="link" onClick={account}>Edit budget</button>}</div>
      <progress value={Math.min(cart.total,cart.budget)} max={cart.budget||1} aria-label="Budget used"/>
      <small>₹{cart.total} of ₹{cart.budget} budget</small></div>}
  </div>
}
