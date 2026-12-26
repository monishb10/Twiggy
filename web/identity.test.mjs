import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'

const base = process.argv[2] || 'http://127.0.0.1:4183'
const credentials = { email: randomUUID() + '@example.invalid', password: randomUUID() }
const input = { diet: 'veg', allergens: ['peanut'], city: 'Bengaluru', budget: 300 }
const saved = { ...input, address: 'Test apartment 5', diet: 'eggetarian' }

async function call(path, method, body, headers = {}, status = 200) {
  const response = await fetch(base + '/api/' + path, {
    method, headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body)
  })
  assert.equal(response.status, status, method + ' ' + path + ' returned ' + response.status)
  const value = await response.json()
  const cookie = response.headers.get('set-cookie')?.split(';')[0]
  return { value, cookie }
}
const read = async headers => (await call('profile', 'GET', undefined, headers)).value
for (const path of ['auth/signup','auth/login']) {
  const {cookie}=await call(path,'POST',credentials,{},410)
  assert.equal(cookie,undefined)
}
console.log('PASS disabled email and password endpoints')

async function issue() {
  const { value } = await call('eval/token', 'POST', input)
  assert.deepEqual(Object.keys(value), ['token'])
  assert.ok(value.token)
  return { Authorization: 'Bearer ' + value.token }
}
const a = await issue()
const b = await issue()
const fakeCookie='twiggy_session='+a.Authorization.split(' ')[1]
await call('profile','GET',undefined,{cookie:fakeCookie},401)
const revoked=await issue()
await call('auth/logout','POST',{},revoked)
await call('profile','GET',undefined,revoked,401)
const first = await read(a)
const second = await read(b)
assert.ok(first.id && second.id && first.id !== second.id)
assert.deepEqual(first.profile, { ...input, address: '' })
await call('profile', 'PUT', { ...input, id: second.id, user_id: second.id, budget: 450 }, a)
assert.equal((await read(a)).profile.budget, 450)
assert.equal((await read(b)).profile.budget, 300)
await call('profile', 'GET', undefined, {}, 401)
await call('profile', 'GET', undefined, { Authorization: 'Bearer ' + '0'.repeat(64) }, 401)
await call('profile', 'PUT', saved, {}, 401)
await call('eval/token', 'POST', { ...input, diet: 'invalid' }, {}, 400)
for (const diet of ['jain','nonveg']) {
  await call('profile', 'PUT', { ...input, diet }, a)
  assert.equal((await read(a)).profile.diet, diet)
}
console.log('PASS distinct identities, isolation, rejected credentials and diet validation')
