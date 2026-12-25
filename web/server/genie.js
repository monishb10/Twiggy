import { dishes } from './catalogue.js'
import { browse, dishQuery, ordinalIndex, showDishDetails, namedRestaurant } from './catalogue-chat.js'

const catalogue = new Map(dishes.map(d=>[d.id,d]))
const words = ['zero','one','two','three','four','five','six','seven','eight','nine','ten']
const quantityOf = s => {
  const n = s.match(/\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\b/i)?.[1]?.toLowerCase()
  return n && (Number(n) || words.indexOf(n))
}
const pick = (s,list) => list[ordinalIndex(s)]?.id
const numberLimit = (s,re) => Number(s.match(re)?.[1])
const exactId = s => s.match(/\bD\d{4}\b/i)?.[0].toUpperCase()

// These commands also work without a provider key. Never infer an approval here.
function command(s) {
  if (/^(?:thanks|thank you|thank you genie|thanks genie)[!. ]*$/i.test(s)) return 'thanks'
  if (/^(?:hi+|hello|hey|good (?:morning|afternoon|evening))(?:[ ,]+genie)?[!.? ]*$/i.test(s)) return 'greet'
  s = s.trim().replace(/^(?:(?:hi|hey|hello)(?: genie)?[,!]\s*|please\s+|(?:can|could|would) you (?:please )?)/ig,'')
  if (/\b(unless|hypothetically|instead of|what if|if|whether)\b|\b(?:do not|don.t|never)\s+(?:add|remove|swap|change|place)\b/i.test(s)) return 'clarify'
  if (/^(?:help|what can you do|how (?:does (?:this|genie) work|can you help(?: me)?))[!.? ]*$/i.test(s)) return 'help'
  if (/^(?:preview|checkout|check out|review|place order|order now)/i.test(s)) return 'preview'
  if (/^(?:add|set|swap|replace|remove|make|change)\b/i.test(s) && /\bor\b/i.test(s)) return 'clarify'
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
  const price = numberLimit(s,/(?:under|below|less than|up to|max(?:imum)?)\s*₹?\s*(\d+)(?:\s*(?:rs|rupees))?\b(?![ -]*min)/i)
  const rupees = numberLimit(s,/(?:budget(?: of)?|for|up to)\s*₹?\s*(\d+)\s*(?:rs|rupees)\b/i)
  if (rupees) f.max_price=rupees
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
  if (/^(?:please )?(?:(?:find|suggest|get|recommend)(?: me)? )?(?:anything|something)(?: (?:nice|good|tasty|delicious))?[!.? ]*$/i.test(s))
    return write('What dish or cuisine would you like?')
  const from = s.match(/^(?:order|get food) from (.+?)(?:[,!?]|$)/i)
  if (from && !namedRestaurant(s))
    return write('I could not find that restaurant. Which restaurant would you like?')
  const direct = command(s)
  if (direct === 'thanks') return write('You’re welcome!')
  if (direct === 'greet' || direct === 'help')
    return write('Hi! I can find dishes, show restaurant menus, or help with your cart. What are you craving?')
  if (/^(?:(?:what (?:happens|would it cost) if|can i afford|can i add|could i add|would adding)\b)/i.test(s) &&
      ordinalIndex(s) >= 0) {
    const dish = state.shown?.[ordinalIndex(s)]
    if (!dish) return write('Which dish should I check against your budget?')
    const total = cart.total + dish.price
    return write('One '+dish.name+' would bring your cart to ₹'+total+
      (total > cart.budget ? ', above your ₹'+cart.budget+' budget.' : ', within your ₹'+cart.budget+' budget.'))
  }
  if (direct === 'clarify') return write('Would you like information about a dish or a change to your cart?')
  const shown = state.shown || []
  // Explicit references and commands already have an authoritative source.
  const details = /\b(allergen|allergens|contain|contains|spicy|spice|cost|price|rating|vegetarian|jain|delivery)\b/i.test(s)
  if (direct==='search' && details && ordinalIndex(s)>=0 && shown.length && !/\brestaurant\b/i.test(s))
    return showDishDetails(s,shown,write)
  const explicitMenu = /\bmenu\b/i.test(s) && (ordinalIndex(s)>=0 || namedRestaurant(s))
  let p={action:direct}
  const needsPlanner = direct==='search' ? !explicitMenu :
    direct==='swap' ? !/less spicy|milder/i.test(s) : direct==='add' && !exactId(s) && ordinalIndex(s)<0
  if (model && needsPlanner) {
    try {
      p=await model.choose({message:s, shown, cart:cart.items, filters:state.filters,
        restaurants:state.places || [], history:(state.turns||[]).slice(-4).map(t=>[t.message,t.reply])})
    } catch (error) {
      // Degrade to the existing read-only catalogue path on provider outages only.
      if (direct!=='search' || !(error.status===429 || error.status>=500 || error.name==='AbortError')) throw error
      model=null
      write('Gemini is unavailable. Using basic search.\n')
    }
  } else model=null
  // A proposed tool call cannot authorize a cart edit or initiate checkout.
  let action = direct === 'search' ? p.action : direct
  const reads = ['search','restaurants','menu','dish_details','cart','track','greet','help','clarify']
  if (direct === 'search' && /\b(?:find|show|suggest|recommend|restaurants?|menus?)\b/i.test(s) &&
      !['cart','track','dish_details'].includes(action))
    action = ['restaurants','menu'].includes(action) ? action : 'search'
  if (direct === 'search' && /^(?:actually )?(?:under|below|up to|within|less than)\s*₹?\s*\d/i.test(s)) action = 'search'
  if (direct === 'search' && shown.length && details && (ordinalIndex(s) >= 0 || /\b(?:it|that dish)\b/i.test(s)))
    action = 'dish_details'
  if (direct === 'search' && !reads.includes(action)) action = 'clarify'
  if (action === 'greet' || action === 'help') return write('I can find dishes and restaurants, show menus and help with your cart.')
  if (action === 'dish_details') return showDishDetails(s,shown,write,p.dish_id)
  if (action === 'clarify') return write('Would you like to find a dish, see a restaurant menu, or change your cart?')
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
  if (['search','restaurants','menu'].includes(action))
    return browse({s,p,state,filters:f,cart,call,model,write})

  const search = async (query,extra={}) =>
    (await call('search_restaurants',{...f,...extra,q:query||'',match_field:'dish'})).results
  const query = dishQuery(s)
  const requested = exactId(s)
  const mentioned = cart.items.filter(i=>i.name.toLowerCase().split(' ').some(w=>w.length>2 && s.toLowerCase().includes(w)))
  const target = mentioned.length===1 ? mentioned[0] : !mentioned.length && cart.items.length===1 ? cart.items[0] : null
  const index = ordinalIndex(s)
  if (action === 'add' && index >= shown.length)
    return write('Which dish should I add? Choose a dish from the displayed menu.')
  const named = shown.filter(d => s.toLowerCase().includes(d.name.toLowerCase()))
  let id = requested || pick(s,shown) || (named.length === 1 && named[0].id)
  if (!id && shown.length === 1 && /\b(it|that one|this one)\b/i.test(s)) id = shown[0].id
  // An ordinal chooses an item. Only an explicit quantity changes how many we add.
  const amount = s.match(/\badd\s+(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\b|\b(?:quantity|qty)\s+(\d+)\b/i)
  const n = action === 'set' ? quantityOf(s) : amount ? quantityOf(amount[1] || amount[2]) : 1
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
