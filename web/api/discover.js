import { searchDishes, ShopError } from '../server/shop.js'

// Public catalogue only. No session, profile, or cart access.
export default function discover(req, res) {
  res.setHeader('Content-Type', 'application/json')
  if (req.method !== 'GET') {
    res.statusCode = 405
    return res.end(JSON.stringify({ error: 'GET only' }))
  }
  const params = new URL(req.url, 'http://localhost').searchParams
  const filters = Object.fromEntries(params)
  filters.allergens = params.getAll('allergens').flatMap(s => s.split(',')).filter(Boolean)
  try {
    const guest = { diet: 'nonveg', allergens: [], city: '', budget: Infinity }
    res.end(JSON.stringify(searchDishes(guest, filters)))
  } catch (error) {
    if (!(error instanceof ShopError)) throw error
    res.statusCode = error.status
    res.end(JSON.stringify({ error: error.message }))
  }
}
