// Test process only. Never expose a login shortcut on the deployed server.
import {createServer} from 'node:http'
import {randomUUID} from 'node:crypto'

export async function localCommerce() {
  delete process.env.DATABASE_URL
  delete process.env.VERCEL
  process.env.TWIGGY_LOCAL_DB='memory://'
  const [{default:genie},{default:mcp},{default:identity},{default:cart},{default:orders},{one},{issueToken}] = await Promise.all([
    import('../api/genie.js'),import('../api/mcp.js'),import('../server/identity.js'),import('../api/cart.js'),
    import('../api/orders.js'),import('../server/db.js'),import('../server/auth.js')
  ])
  const server=createServer((req,res)=>{
    if (req.url==='/mcp') return mcp(req,res)
    if (req.url==='/api/genie') return genie(req,res,{endpoint:base+'/mcp'})
    if (req.url==='/api/cart' || req.url.startsWith('/api/search?')) return cart(req,res)
    if (req.url==='/api/orders' || req.url.startsWith('/api/orders?')) return orders(req,res)
    return identity(req,res)
  })
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve))
  const base='http://127.0.0.1:'+server.address().port
  // Google verification is covered separately in google.test.mjs. Start the
  // conversation with a fresh synthetic signed-in customer for each intent.
  async function testCookie() {
    const id=randomUUID()
    await one('INSERT INTO food_users(id,email,google_sub,profile) VALUES ($1,$2,$3,$4)',
      [id,id+'@example.invalid','fixture-'+id,JSON.stringify({city:'',address:'',diet:'veg',allergens:[],budget:300})])
    return 'twiggy_session='+await issueToken(id,{googleSession:true})
  }
  return {server,base,testCookie}
}
