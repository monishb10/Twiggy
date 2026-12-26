import orders from './api/orders.js'
import mcp from './api/mcp.js'
import genie from './api/genie.js'
import { loadEnv } from 'vite'
import catalogue from './api/restaurants.js'
import identity from './server/identity.js'
import shop from './api/cart.js'
import discover from './api/discover.js'

function installApi(server) {
  const env = loadEnv(server.config.mode, process.cwd(), ['GEMINI_', 'GOOGLE_CLIENT_ID'])
  server.middlewares.use((req, res, next) => {
    const path = req.url.split('?')[0]
    if (path === '/api/genie') return genie(req,res,{
      endpoint:'http://127.0.0.1:' + req.socket.localPort + '/mcp', key:env.GEMINI_API_KEY
    })
    if (path === '/mcp') return mcp(req, res)
    if (path === '/api/orders') return orders(req,res)
    if (path === '/api/discover') return discover(req, res)
    if (path === '/api/search' || path === '/api/cart') return shop(req, res)
    if (/^\/api\/(profile|auth\/(signup|login|logout|google)|eval\/token)$/.test(path))
      return identity(req, res, {googleClientId:env.GOOGLE_CLIENT_ID})
    if (/^\/api\/restaurants(\/[^/]+\/menu)?\/?$/.test(path)) {
      return catalogue(req, res)
    }
    next()
  })
}

export default {
  server: { fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.local-db*/**'] } },
  plugins: [{
    name: 'catalogue',
    configureServer: installApi,
    configurePreviewServer: installApi,
  }],
}
