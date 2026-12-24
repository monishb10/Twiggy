import { dishes } from './catalogue.js'

const catalogue = new Map(dishes.map(d=>[d.id,d]))
const words = ['zero','one','two','three','four','five','six','seven','eight','nine','ten']
const ordinal = ['first','second','third','fourth','fifth']
const quantityOf = s => {
  const n = s.match(/\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\b/i)?.[1]?.toLowerCase()
  return n && (Number(n) || words.indexOf(n))
}
const pick = (s,list) => {
  const index = ordinal.findIndex(w=>new RegExp('\\b'+w+'\\b','i').test(s))
  return index < 0 ? undefined : list[index]?.id
}
const numberLimit = (s,re) => Number(s.match(re)?.[1])
const exactId = s => s.match(/\bD\d{4}\b/i)?.[0].toUpperCase()

// These commands also work without a provider key. Never infer an approval here.
function command(s) {
  if (/^(?:preview|checkout|check out|review|place order|order now)/i.test(s)) return 'preview'
  if (/^(swap|replace)\b/i.test(s)) return 'swap'
  if (/^(make|set|change)\b/i.test(s) && quantityOf(s)) return 'set'
  if (/^add\b/i.test(s)) return 'add'
  if (/^remove\b/i.test(s)) return 'remove'
  if (/^(view |show )?(my )?cart\b/i.test(s)) return 'cart'
  if (/^track/i.test(s)) return 'track'
  return 'search'
}

function constraints(previous, p, s) {
  const f = {...previous}
  for (const k of ['city','diet','max_price','max_eta','min_spice','max_spice'])
    if (p[k] !== undefined && f[k] === undefined) f[k]=p[k]
  const city = s.match(/\b(Bengaluru|Mumbai|Delhi|Hyderabad|Pune|Chennai)\b/i)
  if (city) f.city=city[1]
  const price = numberLimit(s,/(?:under|below|less than|up to|max(?:imum)?)\s*₹?\s*(\d+)\b(?![ -]*min)/i)
  if (price) f.max_price=price-Number(/\b(under|below|less than)\b/i.test(s))
  const eta = numberLimit(s,/(\d+)[ -]*min/i)
  if (eta) f.max_eta=eta
  if (/less spicy|mild/i.test(s)) delete f.min_spice
  else if (/\bspicy\b/i.test(s)) f.min_spice=4
  if (/mild/i.test(s)) f.max_spice=2
  if (/\bveg(etarian)?\b/i.test(s) && !/non[- ]?veg/i.test(s)) f.diet='veg'
  if (/\bjain\b/i.test(s)) f.diet='jain'
  const avoid = [...(previous.allergens||[]),...(p.allergens||[])]
  for (const a of ['peanut','tree nut','dairy','egg','gluten','soy','shellfish'])
    if (new RegExp('(no |without |avoid |allergic to )'+a+'s?\\b|'+a+'[- ]free','i').test(s)) avoid.push(a.replace(' ','_'))
  f.allergens=[...new Set(avoid)]
  return f
}

export async function respond({state, message:s, city, cart, call, model, write, send}) {
  const pending = state.pending
  delete state.pending
  if (/^reset( chat)?$/i.test(s)) {
    for (const key of Object.keys(state)) if (key!=='version') delete state[key]
    return write('Cleared this chat and temporary filters. Your saved profile and cart are unchanged.')
  }
  // The API already matched the owner and the displayed turn version.
  if (/^(yes|confirm|yes,? place order)[.!]?$/i.test(s)) {
    if (!pending || Date.parse(pending.expires_at)<=Date.now()) return write('Please request a fresh order preview first.')
    if (pending.requires_extra_confirmation && !pending.extra) {
      state.pending={...pending,extra:true}
      return write('This exceeds ₹2,000. Confirm the total of ₹'+pending.total+' separately with another yes.')
    }
    const order = await call('place_order',{confirmation_id:pending.confirmation_id,confirmed:true,
      confirmed_over_2000:!!pending.extra})
    state.order=order.id
    send({order})
    return write('Order '+order.id+' · '+order.status+' · ₹'+order.total)
  }
  if (/^(no|stop|cancel)$/i.test(s)) return write('No order placed.')
  const shown = state.shown || []
  const p = model ? await model.choose({message:s, shown, cart:cart.items, filters:state.filters,
    history:(state.turns||[]).slice(-4).map(t=>[t.message,t.reply])}) : { action:command(s) }
  let action = p.action
  const direct = command(s)
  if (direct !== 'search') action=direct
  if (action==='clarify') return write('Which dish would you like?')
  if (action==='preview') {
    state.pending=await call('preview_order')
    return write('Review these items and reply yes to confirm, or no to stop.')
  }
  if (action==='track') {
    if (!state.order) return write('Open Orders to select your order.')
    const order = await call('track_order',{order_id:state.order})
    send({order})
    return write('Order '+order.id+' · '+order.status)
  }
  if (action==='cart') return write('Your cart total is ₹'+cart.total+'.')
  const f = state.filters = constraints(state.filters || {city},p,s)
  const search = async (query,extra={}) => (await call('search_restaurants',{...f,...extra,q:query||''})).results
  const query = p.query ?? s.match(/\b(idli sambar|idli|dosa|paneer|biryani|chaat point 23|rasmalai|pizza|rice)\b/i)?.[0]
  if (action==='search') {
    const matches = await search(query)
    state.shown=matches.slice(0,5)
    if (!matches.length) return write('No matching dishes. Try a different search or type reset to clear temporary filters.')
    if (model) await model.explain({matches:state.shown,filters:f,eta_basis:'City estimate'},write)
    else write('Here are your matches. Times are city estimates.')
    return
  }

  const requested = exactId(s)
  const mentioned = cart.items.filter(i=>i.name.toLowerCase().split(' ').some(w=>w.length>2 && s.toLowerCase().includes(w)))
  const target = mentioned.length===1 ? mentioned[0] : !mentioned.length && cart.items.length===1 ? cart.items[0] : null
  let id = requested || pick(s,shown) || p.dish_id
  const n = (action==='set' ? quantityOf(s) : undefined) || p.quantity || 1
  if (action==='swap') {
    const old = cart.items.find(i=>i.id===p.replace_id) || target
    if (!old) return write('Which dish should I replace?')
    const source = catalogue.get(old.id)
    const less = /less spicy|milder/i.test(s)
    if (less && source.spice_level===0) return write('That dish is already at the lowest spice level.')
    if (less) f.max_spice=Math.min(f.max_spice??5,source.spice_level-1)
    const candidates = await search(less ? '' : p.query)
    const replacement = requested || (p.dish_id!==old.id && p.dish_id) ||
      candidates.find(d=>d.id!==old.id && !cart.items.some(i=>i.id===d.id))?.id
    if (!replacement) return write('No suitable replacement. Your cart is unchanged.')
    await call('add_to_cart',{...f,operation:'swap',replace_id:old.id,dish_id:replacement,quantity:old.quantity})
    return write('Swapped '+old.name+' for '+catalogue.get(replacement).name+'.')
  }
  if (action==='set' || action==='remove') {
    id=requested || pick(s,shown) || target?.id
    if (!id || !cart.items.some(i=>i.id===id))
      return write(action==='set' ? 'Which dish would you like '+(words[n]||n)+' of?' : 'Which dish should I remove?')
    if (action==='set' && cart.items.find(i=>i.id===id).quantity===n) return write('Already at '+n+'. Your cart is unchanged.')
  } else if (!id && query) {
    const matches=await search(query)
    if (matches.length===1) id=matches[0].id
    else if (matches.length) state.shown=matches.slice(0,5)
  }
  if (!id || (!requested && !shown.some(d=>d.id===id) && !cart.items.some(d=>d.id===id) && !query))
    return write('Which dish would you like?')
  const updated=await call('add_to_cart',{...f,dish_id:id,quantity:n,operation:action==='add'?'increment':action})
  write('Cart updated. Total ₹'+updated.total+'.')
}
