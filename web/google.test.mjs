// Local, synthetic identities only. The production Google verifier runs
// against the public key of this test process instead of fetching Google keys.
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { generateKeyPairSync, randomUUID, sign } from 'node:crypto'
import { OAuth2Client } from 'google-auth-library'

delete process.env.DATABASE_URL
delete process.env.VERCEL
delete process.env.GOOGLE_CLIENT_ID
process.env.TWIGGY_LOCAL_DB='memory://'
const {default:identity}=await import('./server/identity.js')
const {default:cart}=await import('./api/cart.js')
const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048})
const certs={fixture:publicKey.export({type:'spki',format:'pem'})}
const original=OAuth2Client.prototype.getFederatedSignonCertsAsync
OAuth2Client.prototype.getFederatedSignonCertsAsync=async()=>({certs})
const clientId='123456-twiggy-fixture.apps.googleusercontent.com'
const email='demo@example.invalid'
const password=randomUUID()
const options={googleClientId:''}
const server=createServer((req,res)=>req.url==='/api/cart'?cart(req,res):identity(req,res,options))
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
const base='http://127.0.0.1:'+server.address().port

async function call(path,body,cookie='',status=200,method=body?'POST':'GET',origin=base) {
  const response=await fetch(base+'/api/'+path,{
    method,headers:{cookie,origin,'content-type':'application/json'},body:JSON.stringify(body)
  })
  const value=await response.json()
  assert.equal(response.status,status,method+' '+path+' '+(value.error||''))
  const set=response.headers.get('set-cookie')
  if (set) assert.match(set,/HttpOnly/)
  return {value,cookie:set?.split(';')[0]}
}
const start=()=>call('auth/google')
const profile=async cookie=>(await call('profile',undefined,cookie)).value
const encode=x=>Buffer.from(JSON.stringify(x)).toString('base64url')
function token(challenge,claims={}) {
  const now=Math.floor(Date.now()/1000)
  const unsigned=encode({alg:'RS256',kid:'fixture'})+'.'+encode({
    iss:'https://accounts.google.com',aud:clientId,sub:'fixture-1',email,email_verified:true,
    iat:now,exp:now+3600,nonce:challenge.value.nonce,name:'Asha Rao',...claims
  })
  return unsigned+'.'+sign('sha256',Buffer.from(unsigned),privateKey).toString('base64url')
}

try {
  assert.deepEqual((await start()).value,{enabled:false})
  await call('auth/google',{},'',503)
  options.googleClientId=clientId
  const a=await start()
  assert.equal(a.value.clientId,clientId)
  const credential=token(a)
  await call('auth/google',{credential},a.cookie,403,'POST','https://example.invalid')
  await call('auth/google',{credential},'',401)
  await call('auth/google',{credential},(await start()).cookie,401)
  await call('auth/google',{credential:credential+'wrong'},a.cookie,401)
  for (const claims of [{iss:'https://example.invalid'},{aud:'wrong'},{exp:Math.floor(Date.now()/1000)-1},
      {email_verified:false},{sub:''},{nonce:'wrong'}]) {
    await call('auth/google',{credential:token(a,claims)},a.cookie,401)
  }
  console.log('PASS disabled configuration, origin, signature, issuer, audience, expiry, nonce and verified email checks')
  const {cookie}=await call('auth/google',{credential},a.cookie)
  const first=await profile(cookie)
  assert.equal(first.display_name,'Asha Rao')
  assert.equal(first.google_linked,true)
  assert.equal(first.mobile,null)
  assert.equal(first.google_sub,undefined)
  assert.equal(first.profile.budget,300)
  await call('auth/google',{credential},a.cookie,401)
  await call('auth/login',{email,password},'',401)
  await call('profile',{contact:{name:'Asha',mobile:'invalid'}},cookie,400,'PATCH')
  await call('profile',{contact:{name:'Asha',mobile:'',id:'another'}},cookie,400,'PATCH')
  await call('profile',{contact:{name:'Asha',mobile:'98765 43210'}},cookie,200,'PATCH')
  await call('profile',{budget:500},cookie,200,'PATCH')
  await call('auth/logout',{},cookie)
  await call('profile',undefined,cookie,401)
  const b=await start()
  const again=await call('auth/google',{credential:token(b)},b.cookie)
  const second=await profile(again.cookie)
  assert.equal(second.id,first.id)
  assert.equal(second.mobile,'+919876543210')
  assert.equal(second.display_name,'Asha')
  assert.equal(second.profile.budget,500)
  await call('profile',{contact:{name:'',mobile:''}},again.cookie,200,'PATCH')
  assert.equal((await profile(again.cookie)).mobile,null)
  const c=await start()
  await call('auth/google',{credential:token(c,{sub:'fixture-2'})},c.cookie,409)
  console.log('PASS Google signup, nonce replay rejection, logout, return, contact edits and subject isolation')

  const localEmail='local@example.invalid'
  const local=await call('auth/signup',{email:localEmail,password})
  await call('profile',{city:'Bengaluru',budget:450},local.cookie,200,'PATCH')
  await call('cart',{dish_id:'D0005'},local.cookie)
  const before=await profile(local.cookie)
  const d=await start()
  const link={credential:token(d,{sub:'fixture-local',email:localEmail})}
  assert.equal((await call('auth/google',link,d.cookie,409)).value.code,'LINK_PASSWORD')
  await call('auth/google',{...link,link:true,password:'incorrect'},d.cookie,401)
  assert.equal((await profile(local.cookie)).google_linked,false)
  const linked=await call('auth/google',{...link,link:true,password},d.cookie)
  const after=await profile(linked.cookie)
  assert.equal(after.id,before.id)
  assert.equal(after.google_linked,true)
  assert.deepEqual(after.profile,before.profile)
  assert.equal((await call('cart',undefined,linked.cookie)).value.total,286)
  const localAgain=await call('auth/login',{email:localEmail,password})
  assert.equal((await profile(localAgain.cookie)).id,before.id)
  console.log('PASS password-confirmed linking, same account, saved cart and password sign-in')
} finally {
  OAuth2Client.prototype.getFederatedSignonCertsAsync=original
  server.close()
}
