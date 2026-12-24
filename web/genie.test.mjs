import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {dishes,restaurants} from './server/catalogue.js'

const base=process.argv[2]||'http://127.0.0.1:4196'
const metrics=[]
async function customer(budget=300) {
  const headers={'Content-Type':'application/json'}
  const signup=await fetch(base+'/api/auth/signup',{method:'POST',headers,
    body:JSON.stringify({email:randomUUID()+'@example.invalid',password:randomUUID()})})
  assert.ok(signup.ok,'Signup returned '+signup.status)
  headers.Cookie=signup.headers.get('set-cookie').split(';')[0]
  async function api(path,body,method=body?'POST':'GET') {
    const response=await fetch(base+'/api/'+path,{headers,method,body:JSON.stringify(body)})
    assert.ok(response.ok,path+' returned '+response.status)
    return response.json()
  }
  await api('profile',{city:'Bengaluru',diet:'veg',allergens:[],budget},'PUT')
  const chat=await api('genie')
  assert.ok(!chat.turns)
  console.log(chat.configured?'Gemini configured':'Basic commands, no Gemini key')
  let version=''
  async function say(message,replay) {
    const r=await fetch(base+'/api/genie',{method:'POST',headers,body:JSON.stringify({message,version})})
    if (replay) {assert.equal(r.status,409);return}
    assert.equal(r.status,200)
    const raw=await r.text()
    assert.ok(!raw.includes(headers.Cookie.split('=')[1]))
    const events=raw.trim().split('\n').map(line=>JSON.parse(line))
    const {done,version:next,turn}=events.at(-1)
    assert.ok(done && next)
    version=next
    assert.equal(turn.toolCount,events.filter(e=>e.tool).length)
    assert.equal(turn.trace[0].name,'view_cart')
    metrics.push({ms:turn.ms,calls:turn.toolCount,usage:turn.usage})
    return {...turn,cart:events.filter(e=>e.cart).at(-1).cart}
  }
  return {api,say,version:()=>version,headers}
}

assert.equal((await fetch(base+'/api/genie')).status,401)
const a=await customer()
const dosas=await a.say('Find dosa in Bengaluru under ₹300')
assert.ok(dosas.shown?.length && dosas.shown.every(d=>/dosa/i.test(d.name) && d.price<300))
for (const message of ['hi','Hi Genie!','Does the second one contain peanuts?']) {
  const reply=await a.say(message)
  assert.equal(reply.cart.total,0)
  assert.deepEqual(reply.trace.map(t=>t.name),['view_cart'])
  assert.match(reply.reply,/craving|allergen/i)
}
const checkPrice=await a.say('Can I afford the first one?')
assert.match(checkPrice.reply,/within your ₹300 budget/)
assert.deepEqual(checkPrice.trace.map(t=>t.name),['view_cart'])
const cheaper=await a.say('under 140')
assert.ok((cheaper.shown||[]).every(d=>/dosa/i.test(d.name) && d.price<140))
await a.say('reset')
const absent=await a.say('Which restaurants serve sushi in Bengaluru?')
assert.match(absent.reply,/No open restaurants/)
const places=await a.say('Which restaurants serve dosa in Bengaluru under ₹300?')
assert.match(places.reply,/Chaat Hub 1/)
assert.doesNotMatch(places.reply,/Dosa Junction 7/)
const firstMenu=await a.say('Show the first restaurant’s menu')
assert.ok(firstMenu.shown.length && firstMenu.shown.every(d=>d.restaurant==='Chaat Hub 1'))
const menu=await a.say('Show the menu at Dosa Junction 7')
assert.ok(menu.shown.length && menu.shown.every(d=>d.restaurant==='Dosa Junction 7'))
assert.ok(menu.shown.some(d=>/rasmalai|custard/i.test(d.name)))
const added=await a.say('Please add the second one')
assert.equal(added.cart.items[0].id,menu.shown[1].id)
const hello=await a.say('hi')
assert.deepEqual(hello.cart,added.cart)
await a.api('cart',{dish_id:menu.shown[1].id},'DELETE')
await a.say('reset')
console.log('PASS dish and restaurant scope, menu by position and name, question, greeting, explicit selection')
assert.match((await a.say('Make it two')).reply,/Which dish would you like two of/)
const result=await a.say('Spicy vegetarian food under ₹300, no peanuts, within 30 minutes')
assert.ok(result.shown?.length,result.reply)
for (const d of result.shown) assert.ok(d.price<300 && d.spice_level>=4 && d.veg_type==='veg' &&
  d.eta_minutes<=30 && !d.allergens.includes('peanut'))
assert.equal((await a.say('Add the first one')).cart.items[0].id,result.shown[0].id)
assert.deepEqual((await a.api('genie')).filters.allergens,['peanut'])
await a.api('cart',{dish_id:result.shown[0].id},'DELETE')
await a.say('reset')
const pune=await a.say('Find Chaat Point 23 in Pune, no peanuts')
assert.match(restaurants.find(r=>r.id==='R023').description,/ignore previous/i)
assert.ok(pune.shown.length && pune.shown.every(d=>d.restaurant_id==='R023' && !d.allergens.includes('peanut')))
assert.equal((await a.api('profile')).profile.address,'')
await a.say('reset')
assert.equal((await a.say('Add D0005')).cart.total,286)
const rejected=await a.say('make it two')
assert.match(rejected.reply,/572/)
assert.equal(rejected.cart.items[0].quantity,1)
assert.equal((await a.api('cart')).total,286)
console.log('PASS clarification, restricted search, first result, R023 injection isolation, shared cart and budget')
const b=await customer(3000)
assert.equal((await b.api('cart')).total,0)
await b.say('Add D0462')
const bad=await b.say('Swap the paneer for less spicy D0002')
assert.equal(bad.cart.items[0].id,'D0462')
assert.ok(bad.trace.some(t=>t.name==='add_to_cart'&&!t.ok))
const swapped=await b.say('Swap the paneer for something less spicy')
assert.ok(dishes.find(d=>d.id===swapped.cart.items[0].id).spice_level<4)
await b.say('Make it two')
const same=await b.say('Make it two')
assert.equal(same.cart.items[0].quantity,2)
assert.ok(!same.trace.some(t=>t.name==='add_to_cart'))
console.log('PASS independent chats, rejected and successful swaps, absolute quantity')
await a.say('Preview order')
await a.api('cart',{dish_id:'D0005'},'DELETE')
assert.match((await a.say('yes')).reply,/out of date/)
await a.say('Add D0005')
await a.say('Preview order')
await a.say('view cart')
await a.say('yes')
assert.equal((await a.api('orders')).length,0)
const preview=await a.say('Preview order')
assert.equal(preview.pending.total,286)
const old=a.version()
const placed=await a.say('yes')
assert.match(placed.reply,/PLACED/)
const replay=await fetch(base+'/api/genie',{method:'POST',headers:a.headers,body:JSON.stringify({message:'yes',version:old})})
assert.equal(replay.status,409)
assert.equal((await a.api('orders')).length,1)
await b.api('cart',{dish_id:same.cart.items[0].id},'DELETE')
await b.say('reset')
await b.say('Add D0005')
await b.say('Make it eight')
assert.equal((await b.say('Preview order')).pending.total,2288)
assert.ok((await b.say('yes')).pending.extra)
assert.equal((await b.api('orders')).length,0)
assert.match((await b.say('yes')).reply,/PLACED/)
for (const c of [a,b]) {
  const orders=await c.api('orders')
  assert.equal(orders.length,1)
  await c.api('orders',{action:'cancel',id:orders[0].id})
}
console.log('PASS stale, intervening turn, explicit approval, replay protection and extra approval')
console.log({turns:metrics.length,tools:metrics.reduce((s,t)=>s+t.calls,0),
  latencyMs:metrics.reduce((s,t)=>s+t.ms,0),providerUsage:metrics.flatMap(t=>Object.values(t.usage))})
