import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const base = process.argv[2] || 'http://127.0.0.1:4184'
const restaurants = JSON.parse(readFileSync('data/restaurants.json'))
const dishes = JSON.parse(readFileSync('data/dishes.json'))
const restaurant = d => restaurants.find(r => r.id === d.restaurant_id)
const profile = { city: 'Bengaluru', allergens: ['peanut'], diet: 'veg', budget: 300 }

async function request(path, token, method = 'GET', body, status = 200) {
  const headers = { 'Content-Type': 'application/json' }
  if (token) headers.Authorization = 'Bearer ' + token
  const r = await fetch(base + '/api/' + path, { method, headers, body: JSON.stringify(body) })
  assert.equal(r.status, status, method + ' ' + path + ' returned ' + r.status)
  return r.json()
}
await request('cart', null, 'GET', undefined, 401)
await request('search', null, 'GET', undefined, 401)
const a = (await request('eval/token', null, 'POST', profile)).token
const b = (await request('eval/token', null, 'POST', profile)).token
const add = (dish_id, status = 200, extra = {}) => request('cart', a, 'POST', { dish_id, ...extra }, status)
const set = (quantity, status = 200) => request('cart', a, 'PUT', { dish_id:'D0005', quantity }, status)
const search = async query => (await request('search?' + query, a)).results
const save = changes => request('profile', a, 'PUT', { ...profile, ...changes })

assert.equal((await add('D0005', 200, { price: 1 })).total, 286)
const denied = await set(2, 409)
assert.equal(denied.proposed_total, 572)
assert.equal(denied.total, 286)
await add('D0004', 409)
assert.equal((await request('cart', a)).total, 286)
assert.equal((await request('cart', b)).total, 0)
await request('cart', b, 'POST', { dish_id: 'D0004' })
assert.equal((await request('cart', a)).items[0].id, 'D0005')
assert.equal((await request('cart', b)).items[0].id, 'D0004')
await save({ budget: 600 })
assert.equal((await set(2)).total, 572)
assert.equal((await set(1)).total, 286)
assert.equal((await request('cart', a, 'DELETE', { dish_id: 'D0005' })).total, 0)
console.log('PASS server price, 286/572 rejection, independent carts, budget change, quantity and removal')

const veg = await search('diet=nonveg&allergens=tree%20nut')
assert.ok(veg.length && veg.every(d => d.veg_type === 'veg' && !d.allergens.some(x => ['tree_nut','peanut'].includes(x))))
await add('D0002', 409, { diet: 'nonveg' })
await add('D0004', 409, { allergens: ['tree nut'] })
await add('D0010', 409)
await add('D0001', 409, { diet: 'jain' })
await save({ diet: 'nonveg', allergens: [], budget: 5000 })
const closed = dishes.find(d => !restaurant(d).is_open)
await add(closed.id, 409)
const city = restaurant(closed).city
const available = await search('city=' + city)
assert.deepEqual(available.map(d => d.id), dishes.filter(d => restaurant(d).city === city && restaurant(d).is_open).map(d => d.id))
const jain = await search('diet=jain')
assert.ok(jain.length && jain.every(d => d.veg_type === 'veg' && d.jain_friendly))
const egg = await search('diet=eggetarian')
assert.ok(egg.some(d => d.veg_type === 'egg') && egg.every(d => d.veg_type !== 'nonveg'))
const all = await search('')
const filtered = await search('cuisine=South%20Indian&spice_level=2&max_price=300&min_rating=3&max_eta=60')
assert.ok(filtered.length)
assert.deepEqual(filtered, all.filter(d => d.cuisine === 'South Indian' && d.spice_level === 2 &&
  d.price <= 300 && d.rating >= 3 && d.eta_minutes <= 60))
assert.ok(all.every(d => d.eta_minutes >= d.prep_minutes))
assert.ok(all.some(d => d.eta_minutes > d.prep_minutes))
assert.deepEqual(await search('max_eta=0'), [])
assert.ok((await search('q=mysore%20masala%20dosa')).some(d => d.id === 'D0001'))
await add('D0002')
await save({ diet: 'veg', budget: 5000 })
await add('D0005', 409)
await request('cart', a, 'DELETE', { dish_id: 'D0002' })
console.log('PASS city, closed restaurants, saved and extra restrictions, direct rejections, spice, price, rating, ETA, empty results and profile recheck')
