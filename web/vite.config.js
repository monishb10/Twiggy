import catalogue from './api/restaurants.js'

function installApi(server) {
  server.middlewares.use((req, res, next) => {
    const path = req.url.split('?')[0]
    if (/^\/api\/restaurants(\/[^/]+\/menu)?\/?$/.test(path)) {
      return catalogue(req, res)
    }
    next()
  })
}

export default {
  plugins: [{
    name: 'catalogue',
    configureServer: installApi,
    configurePreviewServer: installApi,
  }],
}
