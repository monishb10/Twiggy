import { randomUUID } from 'node:crypto'
import { one } from './db.js'
import { restaurants } from './catalogue.js'
import { googleLogin } from './google.js'
import { authenticate, issueToken, setCookie } from './auth.js'

const empty = { city: '', address: '', diet: 'veg', allergens: [], budget: 300 }

function profile({ city, address = '', diet, allergens, budget }, allowEmptyCity=false) {
  if (typeof city !== 'string' || (!allowEmptyCity && !city.trim()) || city.length > 100 ||
      typeof address !== 'string' || address.length > 500 ||
      !['veg', 'jain', 'eggetarian', 'nonveg'].includes(diet) ||
      !Array.isArray(allergens) || allergens.length > 50 ||
      !allergens.every(a => typeof a === 'string' && a.trim() && a.length <= 100) ||
      !Number.isSafeInteger(budget) || budget < 0) return null
  return { city, address, diet, allergens, budget }
}

export async function readBody(req) {
  if (req.body !== undefined) return req.body
  let raw = ''
  req.setEncoding('utf8')
  for await (const chunk of req) {
    raw += chunk
    if (raw.length > 16384) return null
  }
  return JSON.parse(raw)
}

const publicFields = 'id, email, profile, display_name, mobile, google_sub IS NOT NULL AS google_linked'

function contactFields(input) {
  if (!input || typeof input.name!=='string' || typeof input.mobile!=='string' ||
      Object.keys(input).some(k=>!['name','mobile'].includes(k))) return null
  const name=input.name.trim()
  if (name.length>80 || /[\u0000-\u001f\u007f]/.test(name)) return null
  const number=input.mobile.trim().replace(/[() -]/g,'')
  if (!number && input.mobile.trim()) return null
  if (!number) return [name||null,null]
  const indian=number.match(/^(?:\+?91)?([6-9]\d{9})$/)
  if (!indian) return null
  return [name||null,'+91'+indian[1]]
}

export default async function identity(req, res, options={}) {
  function send(status, value) {
    res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store' })
    res.end(JSON.stringify(value))
  }
  const path = req.url.split('?')[0]
  const method = req.method
  const invalid = () => send(400, { error: 'Check your profile fields.' })
  try {
    if (path === '/api/auth/signup' || path === '/api/auth/login')
      return send(410, { error: 'Use Continue with Google to sign in.' })
    const google = path === '/api/auth/google'
    const isProfile = path === '/api/profile'
    if (isProfile ? !['GET','PUT','PATCH'].includes(method) : method !== 'POST' && !(google && method==='GET'))
      return send(405, { error: 'Method not allowed' })
    const logout = path === '/api/auth/logout'
    if (req.headers.origin && !req.headers.authorization && path !== '/api/eval/token' &&
        new URL(req.headers.origin).host !== req.headers.host)
      return send(403, { error: 'Origin rejected' })

    let body
    if (method !== 'GET' && !logout) {
      if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) return invalid()
      try { body = await readBody(req) } catch { return invalid() }
      if (!body || typeof body !== 'object' || Array.isArray(body)) return invalid()
    }

    if (google) return await googleLogin(req,res,send,body,empty,options.googleClientId ?? process.env.GOOGLE_CLIENT_ID)

    if (path === '/api/eval/token') {
      const data = profile(body)
      if (!data) return invalid()
      const id = randomUUID()
      await one('INSERT INTO food_users(id, profile) VALUES ($1, $2)', [id, JSON.stringify(data)])
      return send(200, { token: await issueToken(id) })
    }

    if (isProfile || logout) {
      const session = await authenticate(req)
      if (!session) return send(401, { error: 'Please log in.' })
      if (logout) {
        await one('DELETE FROM food_sessions WHERE digest=$1', [session.digest])
        setCookie(res, '')
        return send(200, { ok: true })
      }
      const id = session.user_id
      if (method === 'GET')
        return send(200, await one(`SELECT ${publicFields} FROM food_users WHERE id=$1`, [id]))
      if (method === 'PATCH') {
        if (Object.hasOwn(body,'delivery')) {
          const d=body.delivery
          if (!d || Object.keys(body).length!==1 ||
              Object.keys(d).some(k=>!['city','address','mobile'].includes(k)) ||
              !restaurants.some(r=>r.city===d.city) ||
              typeof d.address!=='string' || !d.address.trim() || d.address.length>500)
            return send(400,{error:'Enter a delivery address and a supported city.'})
          const fields=contactFields({name:'',mobile:d.mobile})
          if (!fields?.[1]) return send(400,{error:'Enter a valid 10-digit Indian mobile number.'})
          // One write, including invalidation. Preserve other profile fields even
          // if a preference was saved from a different tab.
          const location=JSON.stringify({city:d.city,address:d.address.trim()})
          return send(200,await one(`UPDATE food_users SET profile=profile || $1::jsonb,
            mobile=$2,checkout=NULL WHERE id=$3 RETURNING ${publicFields}`,[location,fields[1],id]))
        }
        if (Object.hasOwn(body,'contact')) {
          const fields = contactFields(body.contact)
          if (!fields || Object.keys(body).length!==1)
            return send(400,{error:'Use a name up to 80 characters and a valid Indian mobile number, or leave either blank.'})
          return send(200, await one(`UPDATE food_users SET display_name=$1, mobile=$2, checkout=NULL
            WHERE id=$3 RETURNING ${publicFields}`, [...fields,id]))
        }
        const allowed = ['city','address','diet','allergens','budget']
        if (!Object.keys(body).length || Object.keys(body).some(key=>!allowed.includes(key))) return invalid()
        for (let attempt=0; attempt<3; attempt++) {
          const old = await one('SELECT profile FROM food_users WHERE id=$1',[id])
          if (body.city && body.city!==old.profile.city && old.profile.address && !Object.hasOwn(body,'address'))
            return send(400,{error:'Provide a delivery address for the new city or explicitly leave it blank.'})
          const next = profile({...old.profile,...body}, !Object.hasOwn(body,'city'))
          if (!next) return invalid()
          const updated = await one(`UPDATE food_users SET profile=$1, checkout=NULL WHERE id=$2 AND profile=$3 RETURNING ${publicFields}`,
            [JSON.stringify(next),id,JSON.stringify(old.profile)])
          if (updated) return send(200,updated)
        }
        return send(409,{error:'Profile changed. Refresh and try again.'})
      }
      const data = profile(body)
      if (!data) return invalid()
      return send(200, await one(`UPDATE food_users SET profile=$1, checkout=NULL WHERE id=$2 RETURNING ${publicFields}`,
        [JSON.stringify(data), id]))
    }

    return send(404, { error: 'Unknown route' })
  } catch (error) {
    console.error('Identity request failed', error.name, error.code)
    return send(503, { error: 'Account service unavailable. Try again later.' })
  }
}
