import { createHash, randomBytes } from 'node:crypto'
import { one } from './db.js'

const digest = value => createHash('sha256').update(value).digest('hex')

export async function issueToken(userId, {googleSession=false}={}) {
  const token = randomBytes(32).toString('hex')
  await one(`INSERT INTO food_sessions(digest,user_id,expires_at,google_session) VALUES ($1, $2, now() + interval '7 days', $3)`,
    [digest(token), userId, googleSession])
  return token
}

export async function authenticate(req) {
  const auth = req.headers.authorization
  const token = auth !== undefined
    ? /^Bearer ([a-f0-9]{64})$/i.exec(auth)?.[1]
    : /(?:^|;\s*)twiggy_session=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || '')?.[1]
  if (!token) return null
  return one(`SELECT user_id, digest FROM food_sessions s
    JOIN food_users u ON u.id=s.user_id
    WHERE digest=$1 AND expires_at > now()
      AND ((s.google_session AND u.google_sub IS NOT NULL)
        OR ($2 AND u.email IS NULL AND u.google_sub IS NULL))`, [digest(token), auth!==undefined])
}

export function setCookie(res, token) {
  const secure = process.env.VERCEL ? '; Secure' : ''
  res.setHeader('Set-Cookie', `twiggy_session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${token ? 604800 : 0}${secure}`)
}
