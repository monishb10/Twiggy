import { authenticate } from '../server/auth.js'
import { readBody } from '../server/identity.js'
import { one } from '../server/db.js'
import { ShopError, searchDishes, viewCart, changeCart } from '../server/shop.js'

export default async function shop(req, res) {
  function send(status, data) {
    res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store' })
    res.end(JSON.stringify(data))
  }
  try {
    const session = await authenticate(req)
    if (!session) return send(401, { error: 'Please log in.' })
    const owner = session.user_id
    const url = new URL(req.url, 'http://localhost')
    if (req.method === 'GET') {
      const user = await one('SELECT profile, cart FROM food_users WHERE id=$1', [owner])
      if (url.pathname === '/api/cart') return send(200, viewCart(user))
      const filters = Object.fromEntries(url.searchParams)
      filters.allergens = url.searchParams.getAll('allergens').flatMap(s => s.split(',')).filter(Boolean)
      return send(200, searchDishes(user.profile, filters))
    }
    if (url.pathname !== '/api/cart' || !['POST','PUT','DELETE'].includes(req.method))
      return send(405, { error: 'Method not allowed' })
    if (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host)
      return send(403, { error: 'Origin rejected' })
    if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) throw new ShopError('JSON required.')
    const body = await readBody(req)
    if (!body || typeof body !== 'object') throw new ShopError('Invalid cart request.')
    return send(200, await changeCart(owner, req.method, body))
  } catch (error) {
    if (error instanceof ShopError) return send(error.status, { error: error.message, ...error.details })
    if (error instanceof SyntaxError) return send(400, { error: 'Invalid JSON.' })
    console.error('Shop failed', error.name, error.code)
    return send(503, { error: 'Search and cart unavailable. Please try again.' })
  }
}
