import pg from 'pg'

async function connect() {
  let db
  if (process.env.DATABASE_URL) {
    db = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 3 })
  } else {
    if (process.env.VERCEL) throw new Error('Missing DATABASE_URL')
    const { PGlite } = await import('@electric-sql/pglite')
    db = new PGlite(process.env.TWIGGY_LOCAL_DB || '.local-db')
  }
  await db.query(`CREATE TABLE IF NOT EXISTS food_users (
    id uuid PRIMARY KEY, email text UNIQUE, password_hash text,
    profile jsonb NOT NULL, created_at timestamptz DEFAULT now()
  )`)
  await db.query(`ALTER TABLE food_users
    ADD COLUMN IF NOT EXISTS google_sub text,
    ADD COLUMN IF NOT EXISTS display_name text,
    ADD COLUMN IF NOT EXISTS mobile text`)
  await db.query('CREATE UNIQUE INDEX IF NOT EXISTS food_users_google_sub ON food_users(google_sub)')
  await db.query(`CREATE TABLE IF NOT EXISTS food_google_nonces (
    nonce text PRIMARY KEY, expires_at timestamptz NOT NULL
  )`)
  await db.query(`CREATE TABLE IF NOT EXISTS food_sessions (
    digest text PRIMARY KEY, user_id uuid NOT NULL REFERENCES food_users(id),
    expires_at timestamptz NOT NULL
  )`)
  // Pre-migration sessions cannot prove which login method issued them.
  await db.query("ALTER TABLE food_sessions ADD COLUMN IF NOT EXISTS google_session boolean NOT NULL DEFAULT false")
  await db.query("ALTER TABLE food_users ADD COLUMN IF NOT EXISTS cart jsonb NOT NULL DEFAULT '{}'::jsonb")
  await db.query("ALTER TABLE food_users ADD COLUMN IF NOT EXISTS cart_revision bigint NOT NULL DEFAULT 0")
  await db.query("ALTER TABLE food_users ADD COLUMN IF NOT EXISTS checkout jsonb")
  await db.query("ALTER TABLE food_users ADD COLUMN IF NOT EXISTS genie jsonb NOT NULL DEFAULT '{}'::jsonb")
  await db.query(`CREATE TABLE IF NOT EXISTS food_orders (
    id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES food_users(id),
    items jsonb NOT NULL, total integer NOT NULL, placed_at timestamptz NOT NULL DEFAULT now(),
    cancelled_at timestamptz
  )`)
  await db.query("ALTER TABLE food_orders ADD COLUMN IF NOT EXISTS delivery jsonb")
  await db.query('CREATE INDEX IF NOT EXISTS food_orders_owner_date ON food_orders(user_id, placed_at DESC)')
  return db
}

let connection
export async function one(sql, params) {
  connection ??= connect().catch(error => { connection = null; throw error })
  const db = await connection
  return (await db.query(sql, params)).rows[0]
}
