import orders from './api/orders.js'
import mcp from './api/mcp.js'
import catalogue from './api/restaurants.js'
import identity from './server/identity.js'
import shop from './api/cart.js'
import discover from './api/discover.js'

function installApi(server) {
  server.middlewares.use((req, res, next) => {
    const path = req.url.split('?')[0]
    if (path === '/mcp') return mcp(req, res)
    if (path === '/api/orders') return orders(req,res)
    if (path === '/api/discover') return discover(req, res)
    if (path === '/api/search' || path === '/api/cart') return shop(req, res)
    if (/^\/api\/(profile|auth\/(signup|login|logout)|eval\/token)$/.test(path))
      return identity(req, res)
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
