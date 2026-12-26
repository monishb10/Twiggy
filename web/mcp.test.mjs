import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'

let base = process.argv[2], local, sql
if (!base) {
  // In-process HTTP fixture allows expiry checks without a production clock override.
  delete process.env.DATABASE_URL
  process.env.TWIGGY_LOCAL_DB = 'memory://'
  const { default: mcp } = await import('./api/mcp.js')
  const { default: identity } = await import('./server/identity.js')
  const { default: orders } = await import('./api/orders.js')
  sql = (await import('./server/db.js')).one
  local = createServer((req,res) => {
    const handler = req.url === '/mcp' ? mcp : req.url === '/api/orders' ? orders : identity
    return handler(req,res)
  })
  await new Promise(resolve => local.listen(0,'127.0.0.1',resolve))
  base = 'http://127.0.0.1:' + local.address().port
}
const endpoint = new URL('/mcp', base)
const clients = []
async function customer(budget) {
  const response = await fetch(new URL('/api/eval/token',base), {
    method:'POST', headers:{'Content-Type':'application/json'},
    body:JSON.stringify({city:'Bengaluru', diet:'veg', allergens:['peanut'], budget})
  })
  assert.equal(response.status,200)
  const { token } = await response.json()
  assert.ok(token)
  const headers = { Authorization: 'Bearer ' + token }
  const client = new Client({name:'twiggy-test',version:'1.0.0'})
  clients.push(client)
  await client.connect(new StreamableHTTPClientTransport(endpoint,{requestInit:{headers}}))
  const { tools } = await client.listTools()
  assert.deepEqual(tools.map(t=>t.name).sort(), [
    'add_to_cart','cancel_order','get_menu','place_order','preview_order',
    'search_restaurants','track_order','view_cart'
  ])
  assert.ok(tools.every(t=>t.inputSchema && t.outputSchema))
  return {
    history: async () => (await fetch(new URL('/api/orders',base),{headers})).json(),
    async call(name,args={},failure) {
      const result = await client.callTool({name,arguments:args})
      const message = result.content[0]?.text || ''
      if (failure) {
        assert.ok(result.isError, name + ' should fail')
        assert.match(message,failure)
        return
      }
      assert.ok(!result.isError, name + ': ' + message.slice(0,160))
      assert.ok(result.structuredContent)
      return result.structuredContent
    }
  }
}

try {
  for (const headers of [{},{Authorization:'Bearer ' + 'a'.repeat(64)}])
    assert.equal((await fetch(endpoint,{method:'POST',headers})).status,401)
  const a = await customer(300), b = await customer(3000)
  console.log('PASS 401, SDK initialization, exactly eight typed tools')
  const menu = await a.call('get_menu',{restaurant_id:'R001'})
  assert.equal(menu.dishes.length,25)
  assert.equal(menu.dishes.find(d=>d.id==='D0001').price,343)
  const hits = await a.call('search_restaurants',{q:'Idli Sambar'})
  assert.equal(hits.eta_basis,'City estimate')
  assert.ok(hits.results.some(d=>d.restaurant_id==='R001' && d.id==='D0005' && d.price===286 && d.eta_minutes>0))
  assert.ok(hits.results.every(d=>d.price<=300 && !d.allergens.includes('peanut') && d.veg_type==='veg'))
  for (const dish_id of ['D0002','D0010'])
    await a.call('add_to_cart',{dish_id},/preferences/)
  const item = {dish_id:'D0005'}
  assert.equal((await a.call('add_to_cart',item)).remaining_budget,14)
  await a.call('add_to_cart',item,/572/)
  assert.equal((await a.call('view_cart')).total,286)
  assert.equal((await b.call('view_cart')).total,0)
  console.log('PASS menu, search, diet, peanut, 286/572 budget and isolated carts')
  const batch = {dish_id:'D0005',additional_dish_ids:['D0007']}
  const saved=await a.call('view_cart')
  await b.call('add_to_cart',{...batch,additional_dish_ids:['D0010']},/preferences/)
  await b.call('add_to_cart',{...batch,additional_dish_ids:['D0002']},/preferences/)
  await b.call('add_to_cart',{...batch,additional_dish_ids:['D0005']},/distinct/)
  await b.call('add_to_cart',{...batch,operation:'set'},/distinct/)
  await b.call('add_to_cart',{...batch,quantity:2},/distinct/)
  assert.equal((await b.call('view_cart')).total,0)
  assert.deepEqual(await a.call('view_cart'),saved)
  const bundle=await customer(800)
  await bundle.call('add_to_cart',item)
  await bundle.call('add_to_cart',batch,/858/)
  assert.equal((await bundle.call('view_cart')).total,286)
  console.log('PASS atomic multi-add rejection, existing cart, isolation, allergens and diet')
  const approve = p => ({confirmation_id:p.confirmation_id,confirmed:true})
  await a.call('place_order',{},/invalid|required/i)
  await a.call('place_order',approve({confirmation_id:randomUUID()}),/out of date/)
  const preview = await a.call('preview_order')
  assert.equal(preview.total,286)
  await a.call('place_order',{confirmation_id:preview.confirmation_id},/invalid|required/i)
  await b.call('place_order',approve(preview),/out of date/)
  if (sql) {
    await sql(`UPDATE food_users SET checkout=jsonb_set(checkout,'{expires_at}','"2000-01-01T00:00:00Z"')
      WHERE checkout->>'confirmation_id'=$1 RETURNING id`,[preview.confirmation_id])
    await a.call('place_order',approve(preview),/out of date/)
    console.log('PASS expired preview in isolated DB')
  }
  const receipt = await a.call('place_order',approve(await a.call('preview_order')))
  const key = {order_id:receipt.id}
  await b.call('track_order',key,/not found/)
  await b.call('cancel_order',key,/not found/)
  assert.equal((await a.call('track_order',key)).id,receipt.id)
  assert.equal((await a.call('cancel_order',key)).status,'CANCELLED')
  await b.call('add_to_cart',item)
  const stale = await b.call('preview_order')
  await b.call('add_to_cart',{...item,quantity:7})
  await b.call('place_order',approve(stale),/out of date/)
  const high = await b.call('preview_order')
  assert.equal(high.total,2288)
  assert.equal(high.requires_extra_confirmation,true)
  await b.call('place_order',approve(high),/2,000/)
  const confirmed = {...approve(high),confirmed_over_2000:true}
  const placed = await b.call('place_order',confirmed)
  assert.equal((await b.call('place_order',confirmed)).id,placed.id)
  assert.equal((await b.history()).length,1)
  assert.equal((await b.call('view_cart')).total,0)
  await b.call('cancel_order',{order_id:placed.id})
  console.log('PASS missing approval, stale/foreign preview, order ownership, tracking, cancellation, extra approval and retry')
} finally {
  await Promise.all(clients.map(c=>c.close()))
  local?.close()
}
