import { readFileSync } from 'node:fs'
import { join } from 'node:path'

function readData(file) {
  return JSON.parse(readFileSync(join(process.cwd(), 'data', file), 'utf8'))
}

export const restaurants = readData('restaurants.json')
export const dishes = readData('dishes.json')

export default function catalogue(req, res) {
  function send(status, data) {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify(data))
  }

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return send(405, { error: 'GET only' })
  }

  const { pathname, searchParams } = new URL(req.url, 'http://localhost')
  const match = pathname.match(/^\/api\/restaurants\/([^/]+)\/menu\/?$/)
  if (match) {
    const restaurant = restaurants.find(place => place.id === match[1])
    if (!restaurant) return send(404, { error: 'Restaurant not found' })
    const menu = dishes.filter(dish => dish.restaurant_id === restaurant.id)
    return send(200, { restaurant, dishes: menu })
  }

  const city = searchParams.get('city')?.trim().toLowerCase()
  const cuisine = searchParams.get('cuisine')?.trim().toLowerCase()
  const open = searchParams.get('is_open') ?? searchParams.get('open')
  if (open !== null && open !== 'true' && open !== 'false') {
    return send(400, { error: 'Use is_open=true or is_open=false' })
  }
  return send(200, restaurants.filter(place =>
    (!city || place.city.toLowerCase() === city) &&
    (!cuisine || place.cuisine.toLowerCase() === cuisine) &&
    (open === null || place.is_open === (open === 'true'))
  ))
}
