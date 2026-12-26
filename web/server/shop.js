import { restaurants, dishes } from './catalogue.js'
import { one } from './db.js'
import { allergenLabel } from './allergens.js'

const places = new Map(restaurants.map(r => [r.id, r]))
const menu = new Map(dishes.map(d => [d.id, d]))
const lower = s => s.trim().toLowerCase()
const known = new Set(dishes.flatMap(d => d.allergens))
const diets = {
  veg: d => d.veg_type === 'veg',
  jain: d => d.veg_type === 'veg' && d.jain_friendly,
  eggetarian: d => ['egg', 'veg'].includes(d.veg_type),
  nonveg: () => true,
}

export class ShopError extends Error {
  constructor(message, status = 400, details = {}) {
    super(message)
    this.status = status
    this.details = details
  }
}

function restrictions(profile, extra = {}) {
  const dietsToCheck = [profile.diet, extra.diet || 'nonveg']
  if (!dietsToCheck.every(d => typeof d === 'string' && Object.hasOwn(diets, d)))
    throw new ShopError('Unknown diet.')
  const avoid = extra.allergens ?? []
  if (!Array.isArray(avoid) || !avoid.every(a => typeof a === 'string'))
    throw new ShopError('Use an array of allergens.')
  const allergens = new Set([...profile.allergens, ...avoid].map(allergenLabel))
  if ([...allergens].some(a => !known.has(a)))
    throw new ShopError('Unrecognized allergen. Catalogue labels: ' + [...known].join(', '))
  return d => dietsToCheck.every(key => diets[key](d)) &&
    !d.allergens.some(a => allergens.has(a))
}

function eligible(dish, matches) {
  return places.get(dish.restaurant_id).is_open && matches(dish)
}

// Local straight-line approximation in km. No street address is geocoded.
function estimate(dish, restaurant, center) {
  const north = restaurant.lat - center.lat
  const east = (restaurant.lng - center.lng) * Math.cos(center.lat * Math.PI / 180)
  const km = 111.2 * Math.hypot(north, east)
  return dish.prep_minutes + Math.ceil(km / 20 * 60)
}

function cityCenter(city) {
  const local = restaurants.filter(r => lower(r.city) === city)
  const mean = key => local.reduce((sum, r) => sum + r[key], 0) / local.length
  return local.length ? { lat: mean('lat'), lng: mean('lng') } : null
}

// Restaurants prepare in parallel. The last arriving dish sets the order ETA.
export function cartJourney(items) {
  const cities=new Set()
  let eta_minutes=0
  for (const {id} of items) {
    const dish=menu.get(id)
    const place=places.get(dish.restaurant_id)
    cities.add(place.city)
    eta_minutes=Math.max(eta_minutes,estimate(dish,place,cityCenter(lower(place.city))))
  }
  if (cities.size!==1) throw new ShopError('Your cart has dishes from different cities. Keep dishes from one city to check out.',409)
  return {city:[...cities][0],eta_minutes}
}

export function menuWithEstimates(restaurant, menu) {
  const center = cityCenter(lower(restaurant.city))
  return menu.map(d => ({ ...d, eta_minutes: estimate(d, restaurant, center) }))
}

export function searchDishes(profile, filters) {
  const city = lower(filters.city || profile.city)
  if (!city) throw new ShopError('Select a city.')
  const matches = restrictions(profile, filters)
  const center = cityCenter(city)
  function numeric(key, fallback) {
    if (!filters[key]) return fallback
    const n = Number(filters[key])
    if (!Number.isFinite(n) || n < 0) throw new ShopError('Invalid ' + key)
    return n
  }
  const maxPrice = Math.min(profile.budget, numeric('max_price', Infinity))
  const minRating = numeric('min_rating', 0)
  const spice = numeric('spice_level', null)
  const maxEta = numeric('max_eta', Infinity)
  const minSpice = numeric('min_spice',0), maxSpice = numeric('max_spice',5)
  const results = []
  for (const d of dishes) {
    const r = places.get(d.restaurant_id)
    if (lower(r.city) !== city || !eligible(d, matches)) continue
    if (filters.cuisine && lower(r.cuisine) !== lower(filters.cuisine)) continue
    if (filters.restaurant_id && r.id !== filters.restaurant_id) continue
    const names = { dish: d.name, restaurant: r.name }
    const name = names[filters.match_field] ?? (d.name + ' ' + r.name)
    if (!lower(name).includes(lower(filters.q || ''))) continue
    if (d.price > maxPrice || d.rating < minRating || (spice !== null && d.spice_level !== spice)) continue
    if (d.spice_level < minSpice || d.spice_level > maxSpice) continue
    const eta_minutes = estimate(d, r, center)
    if (eta_minutes <= maxEta)
      results.push({ ...d, restaurant: r.name, cuisine: r.cuisine, eta_minutes })
  }
  return { results, eta_basis: 'City estimate only. Includes preparation and travel to a city reference point.' }
}

// The browser, MCP and chat share a cart. Read temporary exclusions from
// the same row as the cart, without writing them into the saved profile.
export async function readCustomer(owner) {
  return one(`SELECT profile,cart,cart_revision,checkout,mobile,google_sub IS NOT NULL AS website,
    COALESCE(genie #> '{filters,allergens}', '[]'::jsonb) AS exclusions
    FROM food_users WHERE id=$1`, [owner])
}

export function shoppingProfile({profile,exclusions=[]}) {
  return {...profile, allergens:[...new Set([...profile.allergens,...exclusions])]}
}

export function viewCart(user) {
  const {cart} = user
  const profile = shoppingProfile(user)
  const items = Object.entries(cart).map(([id, quantity]) => {
    const d = menu.get(id)
    return { id, quantity, name: d.name, restaurant: places.get(d.restaurant_id).name, price: d.price }
  })
  const total = items.reduce((sum, i) => sum + i.quantity * i.price, 0)
  let warning
  if (items.length) {
    try {
      const saved = restrictions(profile)
      const blocked = items.find(i => !eligible(menu.get(i.id), saved))
      if (blocked && menu.get(blocked.id).allergens.some(a=>user.exclusions?.includes(a)))
        warning = blocked.name + ' conflicts with an exclusion in Genie. Remove it before checkout.'
      else if (blocked) warning = blocked.name + ' is unavailable or conflicts with your preferences. Remove it.'
      else if (total > profile.budget) warning = 'Cart exceeds your saved budget. Remove items or update your budget.'
    } catch (error) { warning = error.message }
  }
  const cities=new Set(items.map(i=>places.get(menu.get(i.id).restaurant_id).city))
  if (cities.size>1) warning='Your cart contains multiple cities. Remove dishes from other cities before checkout.'
  return { items, total, budget: profile.budget, warning, city:cities.size===1?[...cities][0]:undefined }
}

// One decision point for HTTP and future tools. Never accept a price or owner from the body.
export function decideCartChange(user, method, input) {
  const { dish_id: id, quantity = 1 } = input
  if (!menu.has(id)) throw new ShopError('Unknown dish.', 404)
  const cart = { ...user.cart }
  if (method === 'PUT' && input.quantity === undefined) throw new ShopError('Quantity required.')
  if (method === 'SWAP') {
    const old = input.replace_id
    if (!cart[old] || old === id || cart[old] !== quantity)
      throw new ShopError('Original quantity changed or invalid swap. Review your cart.', 409)
    delete cart[old]
  } else if (method !== 'POST' && !cart[id]) throw new ShopError('Dish is not in your cart.', 404)
  if (method === 'DELETE') delete cart[id]
  else {
    if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 999)
      throw new ShopError('Quantity must be between 1 and 999.')
    cart[id] = method === 'PUT' ? quantity : (cart[id] || 0) + quantity
    if (cart[id] > 999) throw new ShopError('Maximum quantity is 999.')
  }
  const next = viewCart({ ...user, cart })
  // Removing an item remains possible after preferences change.
  if (method !== 'DELETE') {
    const city=places.get(menu.get(id).restaurant_id).city
    if (input.city && lower(String(input.city))!==lower(city))
      throw new ShopError('This dish is in '+city+'. Search again in your selected city.',409)
    if (Object.keys(user.cart).some(key=>places.get(menu.get(key).restaurant_id).city!==city))
      throw new ShopError('Your cart already contains dishes from another city. Switch back or remove them first. Your cart is unchanged.',409)
    const combined = restrictions(shoppingProfile(user), input)
    if (!eligible(menu.get(id), combined))
      throw new ShopError('Dish unavailable or conflicts with your preferences.', 409)
    if (input.filters && !searchDishes(user.profile, input.filters).results.some(d=>d.id===id))
      throw new ShopError('That dish does not match your current search restrictions.', 409)
    if (next.total > next.budget)
      throw new ShopError(`Proposed total ₹${next.total} exceeds your ₹${next.budget} budget. Change the quantity or save a new budget.`,
        409, { proposed_total: next.total, ...viewCart(user) })
    if (next.warning) throw new ShopError(next.warning, 409)
  }
  return { cart, next }
}

export async function changeCart(owner, method, input, additionalIds=[]) {
  // Retry against the latest state if another tab updates the cart or profile.
  for (let attempt = 0; attempt < 3; attempt++) {
    const user = await readCustomer(owner)
    // Validate the entire selection in memory before the single guarded write.
    // On a concurrent edit, rebuild the whole proposal from the latest row.
    let { cart, next } = decideCartChange(user, method, input)
    for (const dish_id of additionalIds) {
      const proposal = decideCartChange({...user,cart}, 'POST', {...input,dish_id})
      cart = proposal.cart
      next = proposal.next
    }
    const updated = await one(`UPDATE food_users SET cart=$1, cart_revision=cart_revision+1, checkout=NULL
      WHERE id=$2 AND cart=$3 AND profile=$4
      AND COALESCE(genie #> '{filters,allergens}', '[]'::jsonb)=$5::jsonb RETURNING id`,
      [JSON.stringify(cart), owner, JSON.stringify(user.cart), JSON.stringify(user.profile), JSON.stringify(user.exclusions)])
    if (updated) return next
  }
  throw new ShopError('Cart changed in another tab. Refresh and try again.', 409)
}
