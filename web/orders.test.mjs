import assert from 'node:assert/strict'
const base=process.argv[2] || 'http://127.0.0.1:4182'
async function request(path,token,method='GET',body,status=200) {
  const response=await fetch(base+'/api/'+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)})
  const result=await response.json()
  assert.equal(response.status,status,path+' '+JSON.stringify(result.error))
  return result
}
const profile={city:'Bengaluru',diet:'veg',allergens:[],budget:3000,address:'Test address'}
const a=(await request('eval/token',null,'POST',profile)).token
const b=(await request('eval/token',null,'POST',profile)).token
const preview=()=>request('orders',a,'POST',{action:'preview'})
const confirm=(token,id,status,extra=false)=>request('orders',token,'POST',{action:'place',confirmation_id:id,confirmed:true,confirmed_over_2000:extra},status)
await request('orders',null,'GET',undefined,401)
assert.deepEqual(await request('orders',a),[])
await request('profile',a,'PATCH',{budget:3500})
assert.equal((await request('profile',a)).profile.address,'Test address')
await request('cart',a,'POST',{dish_id:'D0005'})
const old=await preview()
await request('cart',a,'PUT',{dish_id:'D0005',quantity:8})
await confirm(a,old.confirmation_id,409)
const current=await preview()
assert.equal(current.total,2288)
await confirm(b,current.confirmation_id,409,true)
await confirm(a,current.confirmation_id,409)
const receipts=await Promise.all([confirm(a,current.confirmation_id,200,true),confirm(a,current.confirmation_id,200,true)])
const sale=receipts[0]
assert.equal(receipts[1].id,sale.id)
assert.equal((await confirm(a,current.confirmation_id,200,true)).id,sale.id)
assert.equal((await request('cart',a)).total,0)
assert.equal((await request('orders',a)).length,1)
assert.equal((await request('orders?id='+sale.id,a)).items[0].quantity,8)
await request('orders?id='+sale.id,b,'GET',undefined,404)
await request('orders',b,'POST',{action:'cancel',id:sale.id},404)
assert.equal((await request('orders',a,'POST',{action:'cancel',id:sale.id})).status,'CANCELLED')
console.log('Checkout, budget confirmation, stale previews, isolation, history, retry and cancellation passed.')
