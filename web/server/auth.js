import { createHash, randomBytes } from 'node:crypto'
import { Passport } from 'passport'
import { Strategy } from 'passport-local'
import bcrypt from 'bcryptjs'
import { one } from './db.js'

const passport = new Passport()
passport.use(new Strategy({ usernameField: 'email' }, async (email, password, done) => {
  try {
    const user = await one('SELECT id, password_hash FROM food_users WHERE email=$1', [email])
    const valid = user?.password_hash && await bcrypt.compare(password, user.password_hash)
    done(null, valid ? user : false)
  } catch (error) { done(error) }
}))

export function login(req, res) {
  return new Promise((resolve, reject) => {
    passport.authenticate('local', { session: false }, (err, user) =>
      err ? reject(err) : resolve(user)
    )(req, res, reject)
  })
}

const digest = value => createHash('sha256').update(value).digest('hex')

export async function issueToken(userId) {
  const token = randomBytes(32).toString('hex')
  await one(`INSERT INTO food_sessions VALUES ($1, $2, now() + interval '7 days')`,
    [digest(token), userId])
  return token
}

export async function authenticate(req) {
  const auth = req.headers.authorization
  const token = auth !== undefined
    ? /^Bearer ([a-f0-9]{64})$/i.exec(auth)?.[1]
    : /(?:^|;\s*)twiggy_session=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || '')?.[1]
  if (!token) return null
  return one(`SELECT user_id, digest FROM food_sessions
    WHERE digest=$1 AND expires_at > now()`, [digest(token)])
}

export function setCookie(res, token) {
  const secure = process.env.VERCEL ? '; Secure' : ''
  res.setHeader('Set-Cookie', `twiggy_session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${token ? 604800 : 0}${secure}`)
}
