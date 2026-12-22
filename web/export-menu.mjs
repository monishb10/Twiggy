// Run with node export-menu.mjs when the official dataset changes.
import { readFileSync, writeFileSync } from 'node:fs'

function readDataset(name) {
  const file = new URL(`../twiggy_genie_v1/${name}.json`, import.meta.url)
  return JSON.parse(readFileSync(file, 'utf8'))
}

const restaurant = readDataset('restaurants').find(place => place.id === 'R001')
const dishes = readDataset('dishes').filter(dish => dish.restaurant_id === restaurant.id)
if (dishes.length !== 25) throw new Error('Expected 25 dishes for R001')

writeFileSync(new URL('menu.json', import.meta.url),
  JSON.stringify({ restaurant, dishes }, null, 2) + '\n')
