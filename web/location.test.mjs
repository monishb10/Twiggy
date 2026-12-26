import assert from 'node:assert/strict'
import {localCommerce} from './evals/local.mjs'
import {restaurants} from './server/catalogue.js'

delete process.env.GEMINI_API_KEY
const {base,server,testCookie}=await localCommerce()
try {
  const headers={cookie:await testCookie(),'Content-Type':'application/json'}
  async function api(path,body,status=200,method=body?'POST':'GET') {
    const response=await fetch(base+'/api/'+path,{method,headers,body:JSON.stringify(body)})
    assert.equal(response.status,status,path)
    return response
  }
  let version=''
  async function chat(city,message) {
    const response=await api('genie',{message,version,city})
    const result=JSON.parse((await response.text()).trim().split('\n').at(-1))
    version=result.version
    return result
  }
  const delivery={city:'Bengaluru',address:'Test street',mobile:'9876543210'}
  await api('profile',{delivery},200,'PATCH')
  await api('profile',{budget:4000},200,'PATCH')
  const options=async (header,message,expected)=>{
    const {turn,filters}=await chat(header,message)
    assert.equal(filters.city,expected)
    assert.ok(turn.shown?.length)
    for (const d of turn.shown)
      assert.equal(restaurants.find(r=>r.id===d.restaurant_id).city,expected)
    return turn.shown[0].id
  }
  await options('Bengaluru','find dosa','Bengaluru')
  const id=await options('Chennai','what food is available','Chennai')
  await chat('Chennai','add the first one')
  const saved=await (await api('cart')).json()
  assert.equal(saved.city,'Chennai')
  assert.equal(saved.items[0].id,id)
  assert.equal((await chat('Chennai','do you deliver in Delhi?')).filters.city,'Chennai')
  await options('Chennai','what food is available in Delhi','Delhi')
  await chat('Delhi','add the first one')
  await api('cart',{dish_id:'D0008'},409)
  assert.deepEqual(await (await api('cart')).json(),saved)
  assert.match((await chat('Delhi','Preview order')).turn.reply,/Chennai/)
  assert.equal((await chat('Chennai','Preview order')).turn.deliveryCity,'Chennai')
  assert.equal((await (await api('profile')).json()).profile.address,delivery.address)
  await api('profile',{delivery:{...delivery,city:'Chennai',address:'New street'}},200,'PATCH')
  assert.ok((await chat('Chennai','Preview order')).turn.pending)
  assert.match((await chat('Delhi','yes')).turn.reply,/fresh order preview/)
  assert.deepEqual(await (await api('orders')).json(),[])
  assert.deepEqual(await (await api('cart')).json(),saved)
  console.log('PASS header, named city, coverage, cart isolation, delivery and stale approval')
} finally {server.close()}
