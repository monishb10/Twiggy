import { restaurants, dishes } from '../server/catalogue.js'
import { menuWithEstimates } from '../server/shop.js'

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
    if (searchParams.has('eta')) {
      return send(200, { restaurant, dishes: menuWithEstimates(restaurant, menu) })
    }
    return send(200, { restaurant, dishes: menu })
  }

  const city = searchParams.get('city')?.trim().toLowerCase()
  const cuisine = searchParams.get('cuisine')?.trim().toLowerCase()
  const open = searchParams.get('is_open') ?? searchParams.get('open')
  if (open !== null && open !== 'true' && open !== 'false') {
    return send(400, { error: 'Use is_open=true or is_open=false' })
  }
  const filtered = restaurants.filter(place =>
    (!city || place.city.toLowerCase() === city) &&
    (!cuisine || place.cuisine.toLowerCase() === cuisine) &&
    (open === null || place.is_open === (open === 'true'))
  )
  if (!searchParams.has('covers')) return send(200,filtered)
  const covers = new Map()
  for (const dish of dishes) if (!covers.has(dish.restaurant_id)) covers.set(dish.restaurant_id,dish.name)
  return send(200,filtered.map(place => ({ ...place, cover_dish: covers.get(place.id) })))
}
