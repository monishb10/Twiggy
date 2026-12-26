import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { OAuth2Client } from 'google-auth-library'
import bcrypt from 'bcryptjs'
import { issueToken, setCookie } from './auth.js'
import { one } from './db.js'

const verifier = new OAuth2Client()
const digest = value => createHash('sha256').update(value).digest('hex')
const maxAge = 600
const expired = {error:'Google sign-in expired. Try again.', code:'GOOGLE_RETRY'}

function challengeCookie(value) {
  const secure=process.env.VERCEL ? '; Secure' : ''
  return `twiggy_google=${value}; Path=/api/auth/google; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`
}

// The GIS popup sends a credential to our JavaScript callback. Only the
// browser with the matching HttpOnly cookie can finish that login.
export async function googleLogin(req,res,send,body,defaults,configuredId) {
  const clientId=configuredId?.trim()
  if (!/^\d+-[a-z0-9_-]+\.apps\.googleusercontent\.com$/i.test(clientId||'')) {
    return req.method==='GET' ? send(200,{enabled:false}) : send(503,{error:'Google sign-in is not configured.'})
  }
  const now=Math.floor(Date.now()/1000)
  if (req.method==='GET') {
    if (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site']!=='same-origin')
      return send(403,{error:'Open the sign-in page on Twiggy.'})
    const secret=now+'.'+randomBytes(32).toString('hex')
    res.setHeader('Set-Cookie',challengeCookie(secret))
    return send(200,{enabled:true,clientId,nonce:digest(secret)})
  }
  const host=req.headers.host
  const local=!process.env.VERCEL && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)
  if (!host || (req.headers.origin!=='https://'+host && !(local && req.headers.origin==='http://'+host)))
    return send(403,{error:'Origin rejected.'})
  const secret=/(?:^|;\s*)twiggy_google=(\d{10}\.[a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie||'')?.[1]
  const age=now-Number(secret?.split('.')[0])
  if (!secret || age<0 || age>=maxAge) return send(401,expired)
  if (typeof body.credential!=='string' || !body.credential || body.credential.length>8192)
    return send(400,{error:'A Google credential is required.'})

  let claims
  try {
    const ticket=await verifier.verifyIdToken({idToken:body.credential,audience:clientId})
    claims=ticket.getPayload()
  } catch {
    // Library errors can include the credential. Never log or reflect them.
    return send(401,{error:'Could not verify Google sign-in. Try again or use email.',code:'GOOGLE_RETRY'})
  }
  const nonce=digest(secret)
  const email=typeof claims?.email==='string'?claims.email.trim().toLowerCase():''
  if (claims?.nonce!==nonce || !Number.isInteger(claims.exp) || claims.exp<=Math.floor(Date.now()/1000))
    return send(401,expired)
  if (claims.email_verified!==true || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length>254 ||
      typeof claims.sub!=='string' || !claims.sub || claims.sub.length>255)
    return send(401,{error:'Choose a Google account with a verified email address.'})

  const name=typeof claims.name==='string'?claims.name.trim().slice(0,80)||null:null
  // Only Google's stable subject can sign in directly. An email match alone
  // must never grant access to a password account's cart or orders.
  let user=await one('SELECT id FROM food_users WHERE google_sub=$1',[claims.sub])
  let existing
  if (!user) {
    existing=await one('SELECT id,password_hash,google_sub FROM food_users WHERE email=$1',[email])
    if (existing) {
      if (existing.google_sub || !existing.password_hash)
        return send(409,{error:'Use the Google account already connected to this email.'})
      if (body.link!==true)
        return send(409,{code:'LINK_PASSWORD',email,error:'Confirm your Twiggy password to connect Google.'})
      if (typeof body.password!=='string' || Buffer.byteLength(body.password)>72 ||
          !await bcrypt.compare(body.password,existing.password_hash))
        return send(401,{error:'Incorrect Twiggy password.'})
    }
  }

  // Only a verified, authorized login may consume a nonce. Unique insertion
  // prevents concurrent submissions and replay across serverless instances.
  const used=await one(`WITH cleanup AS (
    DELETE FROM food_google_nonces WHERE expires_at<=now()
  ) INSERT INTO food_google_nonces(nonce,expires_at) VALUES ($1,to_timestamp($2))
    ON CONFLICT DO NOTHING RETURNING nonce`,[nonce,claims.exp])
  if (!used) return send(401,expired)
  if (!user && existing) {
    user=await one(`UPDATE food_users SET google_sub=$1,display_name=COALESCE(display_name,$2)
      WHERE id=$3 AND google_sub IS NULL AND password_hash=$4 RETURNING id`,
      [claims.sub,name,existing.id,existing.password_hash])
  } else if (!user) {
    user=await one(`INSERT INTO food_users(id,email,profile,google_sub,display_name)
      VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING RETURNING id`,
      [randomUUID(),email,JSON.stringify(defaults),claims.sub,name])
  }
  if (!user) return send(409,{error:'Account changed. Please sign in again.',code:'GOOGLE_RETRY'})
  setCookie(res,await issueToken(user.id))
  return send(200,{ok:true})
}
