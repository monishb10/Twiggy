import assert from 'node:assert/strict'
import {localCommerce} from './evals/local.mjs'

const {base,server,testCookie}=await localCommerce()
try {
  const cookie=await testCookie()
  const other=await testCookie()
  async function request(path,body,status=200,session=cookie) {
    const response=await fetch(base+'/api/'+path,{
      method:!body?'GET':path==='profile'?'PATCH':'POST',
      headers:{cookie:session,'Content-Type':'application/json'},body:JSON.stringify(body)
    })
    const result=await response.json()
    assert.equal(response.status,status,path+' '+(result.error||''))
    return result
  }
  const preview=status=>request('orders',{action:'preview'},status)
  const place=(p,status)=>request('orders',{action:'place',confirmation_id:p.confirmation_id,confirmed:true},status)
  const delivery={city:'Bengaluru',address:'7 Garden Road',mobile:'98765 43210'}
  await request('profile',{city:'Bengaluru',budget:900,diet:'veg',allergens:['shellfish']})
  await request('cart',{dish_id:'D0005'})
  await request('cart',{dish_id:'D0020'})
  const incomplete=await preview(409)
  assert.equal(incomplete.code,'DELIVERY_REQUIRED')
  assert.equal(incomplete.city,delivery.city)
  await request('profile',{address:'Previously saved'})
  assert.equal((await preview(409)).code,'DELIVERY_REQUIRED')
  for (const fields of [{mobile:'123'},{address:'  '},{city:'unknown'},{user_id:other}])
    await request('profile',{delivery:{...delivery,...fields}},400)
  assert.equal((await request('profile')).profile.address,'Previously saved')
  await request('profile',{address:''})
  await request('profile',{contact:{name:'Customer',mobile:delivery.mobile}})
  assert.equal((await preview(409)).code,'DELIVERY_REQUIRED')
  const user=await request('profile',{delivery})
  assert.equal(user.display_name,'Customer')
  assert.equal(user.mobile,'+919876543210')
  assert.deepEqual(user.profile,{city:'Bengaluru',address:delivery.address,diet:'veg',budget:900,allergens:['shellfish']})
  assert.deepEqual(await request('orders'),[])
  const before=await preview()
  assert.equal(before.delivery.eta_minutes,57)
  assert.equal(before.delivery.mobile_last4,'3210')
  assert.ok(!JSON.stringify(before).includes(user.mobile))
  await request('profile',{contact:{name:'Customer',mobile:'9000003210'}})
  await place(before,409)
  const revised=await preview()
  await request('profile',{delivery:{...delivery,address:'8 Garden Road'}})
  await place(revised,409)
  assert.equal((await request('cart')).items.length,2)
  const final=await preview()
  const order=await place(final)
  assert.equal((await place(final)).id,order.id)
  assert.equal(order.delivery.address,'8 Garden Road')
  assert.equal(Date.parse(order.delivery.expected_at)-Date.parse(order.placed_at),57*60000)
  await request('profile',{delivery:{...delivery,address:'New address'}})
  const path='orders?id='+order.id
  assert.deepEqual((await request(path)).delivery,order.delivery)
  await request(path,undefined,404,other)
  assert.deepEqual(await request('orders',undefined,200,other),[])
  assert.equal((await request('orders')).length,1)
  assert.equal((await request('orders',{action:'cancel',id:order.id})).status,'CANCELLED')
  assert.deepEqual((await request(path)).delivery,order.delivery)
  console.log('PASS missing fields, atomic save, review, stale approvals, longest ETA, snapshots, isolation and cancellation')
} finally {server.close()}
