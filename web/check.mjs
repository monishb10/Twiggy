import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const origin = process.argv[2] || 'http://127.0.0.1:4182'
const url = origin + '/api/restaurants'
const places = JSON.parse(readFileSync('../twiggy_genie_v1/restaurants.json'))
const dishes = JSON.parse(readFileSync('../twiggy_genie_v1/dishes.json'))

async function get(path, expected) {
  const response = await fetch(url + path)
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), expected)
  console.log('PASS', path || 'all restaurants', expected.length ?? expected.dishes.length)
}

assert.equal(places.length, 120)
await get('', places)
const chennai = places.filter(r => r.city === 'Chennai')
assert.equal(chennai.length, 20)
await get('?city=Chennai', chennai)
await get('?cuisine=South%20Indian', places.filter(r => r.cuisine === 'South Indian'))
await get('?is_open=false', places.filter(r => !r.is_open))
await get('?city=chennai&is_open=true', chennai.filter(r => r.is_open))

const restaurant = places.find(r => r.id === 'R001')
const menu = dishes.filter(d => d.restaurant_id === restaurant.id)
assert.equal(restaurant.name, 'Chaat Hub 1')
assert.equal(menu.length, 25)
const dosa = menu.find(d => d.id === 'D0001')
assert.equal(dosa.name, 'Mysore Masala Dosa')
assert.equal(dosa.price, 343)
await get('/R001/menu', { restaurant, dishes: menu })
assert.equal((await fetch(url + '/unknown/menu')).status, 404)
assert.equal((await fetch(url + '?open=maybe')).status, 400)
console.log('PASS D0001, 404 and 400')
