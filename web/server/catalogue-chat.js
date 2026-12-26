import { dishes, restaurants } from './catalogue.js'
import { withoutExclusions } from './allergens.js'

const cuisines = [...new Set(restaurants.map(r => r.cuisine))]
const baseNames = dishes.map(d => d.name.toLowerCase().split(' (')[0])
const dishTerms = [...new Set([...baseNames, ...baseNames.flatMap(n => n.split(' '))])]
  .filter(n => n.length > 2 && !['veg','dum'].includes(n)).sort((a,b) => b.length-a.length)
const ordinals = ['first','second','third','fourth','fifth']
const normalize = value => value.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
const contains = (s, term) => (' '+normalize(s)+' ').includes(' '+normalize(term)+' ')

export function ordinalIndex(s) {
  const position = s.match(/\b(?:option|number|item)\s+([1-9])\b|\b([1-9])(?:st|nd|rd|th)\b/i)
  return position ? Number(position[1] || position[2])-1 : ordinals.findIndex(word => contains(s,word))
}

export function namedRestaurant(s) {
  return restaurants.find(r => contains(s,r.name) || contains(s,r.id))
}

export function dishQuery(s) {
  const food = withoutExclusions(s)
  return dishTerms.find(term => contains(food,term))
}

// Free-text q matches dish names. Price, diet, allergens, cuisine and meal
// occasions are separate concepts; a planner can repeat them in its q field.
function requestedDishText(message, candidate, cuisine) {
  if (!candidate || !contains(message,candidate)) return ''
  let term = normalize(candidate)
  if (cuisine) term = (' '+term+' ').replace(' '+normalize(cuisine)+' ',' ').trim()
  const words = term.replace(/\b(?:vegetarian|veg|nonveg|jain|eggetarian|food|dishes|dish|meal|meals|dinner|lunch|breakfast|something|anything|light|spicy|mild|desserts?|a|an|the|options?|under|below|rs|rupees|free|without|no|dairy|gluten|peanuts?|eggs?|soy|tree nuts?|shellfish|\d+)\b/g,' ').trim()
  return words ? candidate.trim() : ''
}

function basicDishText(s) {
  const name = s.match(/^(?:please )?(?:find|search for|show|suggest|recommend)(?: me)? (.+?)(?: (?:in|under|below|within|for|without) |[?.!]|$)/i)?.[1]?.trim()
  if (name && !/\b(?:food|dishes|dish|options|something|anything|meals?|restaurants?|breakfast|lunch|dinner|spicy|vegetarian|budget|affordable)\b/i.test(name))
    return name
}

export function showDishDetails(s, shown, write, suggestedId) {
  const index = ordinalIndex(s)
  const named = shown.filter(d => contains(s,d.name) || contains(s,d.id))
  const dish = index >= 0 ? shown[index] : named.length === 1 ? named[0] :
    shown.find(d => d.id === suggestedId) || (shown.length === 1 && shown[0])
  if (!dish) return write('Which dish do you mean? You can use its name or number in the results.')
  const allergens = dish.allergens.length ? 'Listed allergens include '+dish.allergens.join(', ')+'.' : 'No allergens are listed.'
  write(dish.name+' at '+dish.restaurant+' costs ₹'+dish.price+'. It is '+dish.veg_type+
    ', spice '+dish.spice_level+'/5, rating '+dish.rating+'/5. '+allergens+' Estimated delivery: '+dish.eta_minutes+' minutes (city estimate).')
}

// Use the authenticated MCP search for every recommendation, including menus.
export async function browse({s,p,state,filters,cart,call,model,write}) {
  const previous = state.browse || {}
  const more = s==='show more'
  const refinement = more || !dishQuery(s) && /^(?:actually\s+)?(?:under|below|within|up to|less than|cheaper|budget friendly for|make that)\b/i.test(s)
  const scope = refinement ? {...previous} : {}
  const menu = /\bmenu\b/i.test(s) || p.action === 'menu'
  const listPlaces = /\b(restaurants?|caf[eé]s?|eater(?:y|ies)|spots?|places? (?:to eat|for)|where (?:can (?:i|we)|to|should (?:i|we)) (?:eat|find|get|order|go))\b/i.test(s)
  const asksForFood = /\b(?:breakfast|lunch|dinner|snacks?|meals?|dishes|food|desserts?)\b/i.test(s)
  const refersToPlaces = !!state.places?.length && /\b(?:which of (?:them|those)|which ones|of these)\b/i.test(s)
  const named = namedRestaurant(s)
  const index = ordinalIndex(s)
  const referencedPlace = index >= 0 && state.places?.[index] && /\b(open|rating|cuisine|serve|menu|restaurant)\b/i.test(s)
  let place = named || (referencedPlace ? state.places[index] : undefined)
  if (menu && !place) {
    if (index >= 0) place = state.places?.[index]
    else if (p.restaurant_name) place = namedRestaurant(p.restaurant_name)
    else if (/^(?:(?:show|view|open)(?: me)? )?(?:its |their |the )?menu[?!.]?$/i.test(s))
      place = restaurants.find(r => r.id === previous.restaurant_id)
    if (!place) return write('Which restaurant’s menu would you like? Give its name or its number in the restaurant list.')
  }
  // Remove the restaurant name before looking for a dish such as dosa or biryani.
  const foodText = named ? s.toLowerCase().replace(named.name.toLowerCase(),'').replace(named.id.toLowerCase(),'') : s
  const cuisineText = foodText.replace(/\bdessert\b/gi,'desserts')
  const cuisine = cuisines.find(c => contains(cuisineText,c)) ||
    requestedDishText(cuisineText,p.cuisine) || undefined
  const textWithoutCuisine = cuisine && listPlaces ? foodText.toLowerCase().replace(cuisine.toLowerCase(),'') : foodText
  const literal = dishQuery(textWithoutCuisine.replace(/\bbiryanis\b/gi,'biryani'))
  const requestedName = s.match(/\b(?:restaurants?|places) (?:named|called)\s+(.+?)(?:\s+in\s+|[?.!]|$)/i)?.[1] || p.restaurant_name
  const nameSearch = !place && requestedName && listPlaces && (!literal || /\b(?:named|called)\b/i.test(s))
  if (!refinement) {
    scope.variety = /^show available food\b/i.test(s)
    scope.breakfast = !literal && /\b(?:breakfast|morning)\b/i.test(s)
    scope.ranked = /\b(best|top|highest[- ]rated)\b/i.test(s)
    scope.group = !menu && !place && (listPlaces || (!literal && (!asksForFood || refersToPlaces) && p.action === 'restaurants'))
    scope.match_field = nameSearch ? 'restaurant' : 'dish'
    const served = s.match(/\b(?:serve|serves|serving|offer|offering)\s+(.+?)(?:\s+(?:in|under|below|within)\s+|[?.!]|$)/i)?.[1]
    const proposed = served || p.query || (listPlaces ? '' : basicDishText(s))
    const inferredDish = place || menu ? '' : requestedDishText(textWithoutCuisine,proposed,cuisine)
    // Preserve a customer's explicit unknown dish even when the planner guesses another.
    const typedDish = !place && !menu && !listPlaces && requestedDishText(s,basicDishText(s),cuisine)
    scope.q = nameSearch ? requestedName : literal || typedDish || inferredDish || ''
    scope.restaurant_id = place?.id
    scope.cuisine = cuisine
  }
  scope.cheapest = /budget[- ]friendly|cheapest|affordable/i.test(s) || !!scope.cheapest
  if (menu && place && !named) scope.q = ''
  const args = {...filters, q:scope.q, breakfast:scope.breakfast, variety:scope.variety, match_field:scope.match_field || 'dish',
    cuisine:scope.cuisine, restaurant_id:scope.restaurant_id, group_by_restaurant:!!scope.group,
    cheapest_first:scope.cheapest, highest_rated_first:scope.ranked}
  const count = s.match(/^(?:order|get me) (\d+)\b/i)?.[1] ||
    s.match(/\bfor (two|three|four)\s*(?:people|servings|portions)?[.!? ]*$/i)?.[1] ||
    s.match(/\bfor (\d+) (?:people|servings|portions)[.!? ]*$/i)?.[1]
  const portions = more ? scope.portions : Number(count) || ({two:2,three:3,four:4})[count]
  scope.portions=portions
  scope.offset=more ? (previous.offset||0)+5 : 0
  if (scope.offset) args.offset=scope.offset
  if (portions > 1) {
    args.max_price = Math.min(args.max_price ?? Infinity,Math.floor((cart.budget-cart.total)/portions))
    args.max_price = Math.max(0,args.max_price)
  }
  let intro = ''
  if (place) {
    const {restaurant} = await call('get_menu',{restaurant_id:place.id})
    intro = restaurant.name+' · '+restaurant.cuisine+' · '+restaurant.city+' · rating '+restaurant.rating+'/5 · '+
      (restaurant.is_open ? 'open.' : 'closed.')
  }
  const data = await call('search_restaurants',args)
  if (more && !data.results.length && !data.restaurants?.length)
    return write('That’s the end of these results. Would you like to try a different dish or cuisine?')
  state.browse = scope
  // There are at most 20 restaurants per city in this catalogue (one MCP page).
  const places = data.restaurants || []
  state.places = places.slice(0,5)
  state.shown = data.results.slice(0,5)
  if (scope.group) {
    if (!state.places.length) return write('No open restaurants match those preferences in '+filters.city+'.')
    return write(data.total_matches+' matching restaurants in '+filters.city+'.\n'+state.places.map((r,i) => (i+1)+'. '+r.name+' · '+r.cuisine+' · '+r.city+
      ' · rating '+r.rating+'/5 · matching dishes from ₹'+r.from_price).join('\n')+
      '\nYou can ask for the menu of any restaurant in this list.')
  }
  if (!state.shown.length && portions > 1)
    return write('No matching dish fits '+portions+' portions within your remaining ₹'+(cart.budget-cart.total)+' budget. Would you like fewer portions?')
  if (!state.shown.length) {
    const target=scope.q ? ' for '+scope.q : ''
    return write([intro,'No matching dishes'+target+' in '+filters.city+' with these preferences. Would you like to try a different dish?'].filter(Boolean).join(' '))
  }
  if (intro) return write(intro+' Here are matching dishes from its menu.')
  const countShown=state.shown.length
  if (literal || refinement && scope.q)
    return write('I found '+countShown+(more?' more':'')+' '+(scope.q || literal)+' option'+(countShown===1?'':'s')+' in '+filters.city+'.')
  // The structured cards already describe a routine recommendation. Keep the
  // streamed provider summary for turns explicitly requesting an explanation.
  if (model && /\b(?:why|explain|compare|difference)\b/i.test(s)) {
    try { return await model.explain({matches:state.shown,filters,eta_basis:'City estimate'},write) }
    catch (error) {
      if (!(error.status===429 || error.status>=500 || error.name==='AbortError')) throw error
      model.onFallback?.('reply',error)
    }
  }
  if (scope.breakfast) return write('Here '+(countShown===1?'is a breakfast idea':'are '+countShown+' breakfast ideas')+' in '+filters.city+'.')
  write('Here '+(countShown===1?'is one option':'are '+countShown+(more?' more':'')+' options')+' in '+filters.city+'. Times are city estimates.')
}
