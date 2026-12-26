import { authenticate } from '../server/auth.js'
import { readBody } from '../server/identity.js'
import { ShopError } from '../server/shop.js'
import { listOrders, getOrder, previewOrder, placeOrder, cancelOrder } from '../server/orders.js'

export default async function orders(req,res) {
  function send(status, data) {
    res.writeHead(status, { 'Content-Type':'application/json', 'Cache-Control':'private, no-store' })
    res.end(JSON.stringify(data))
  }
  try {
    const session = await authenticate(req)
    if (!session) return send(401,{error:'Please log in.'})
    const owner = session.user_id
    if (req.method === 'GET') {
      const id = new URL(req.url,'http://localhost').searchParams.get('id')
      return send(200,id ? await getOrder(owner,id) : await listOrders(owner))
    }
    if (req.method !== 'POST') return send(405,{error:'Method not allowed.'})
    if (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host)
      return send(403,{error:'Origin rejected.'})
    if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) return send(415,{error:'JSON required.'})
    const body = await readBody(req)
    if (body?.action === 'preview') return send(200,await previewOrder(owner))
    if (body?.action === 'place') return send(200,await placeOrder(owner,body))
    if (body?.action === 'cancel') return send(200,await cancelOrder(owner,body.id))
    return send(400,{error:'Unknown order action.'})
  } catch (e) {
    if (e instanceof ShopError) return send(e.status,{error:e.message,...e.details})
    if (e instanceof SyntaxError) return send(400,{error:'Invalid JSON.'})
    console.error('Order request failed',e.name,e.code)
    return send(503,{error:'Orders unavailable. Please try again.'})
  }
}
