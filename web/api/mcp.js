import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { authenticate } from '../server/auth.js'
import { createTools } from '../server/mcp.js'

export default async function mcp(req, res) {
  res.setHeader('Cache-Control', 'private, no-store')
  function reject(status, message) {
    res.writeHead(status, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32000, message } }))
  }
  try {
    // Never fall back to a browser cookie on this endpoint.
    const session = req.headers.authorization && await authenticate(req)
    if (!session) {
      res.setHeader('WWW-Authenticate', 'Bearer realm="Twiggy"')
      return reject(401, 'Supply a valid bearer token.')
    }
    const origin = req.headers.origin
    if (origin && !['https://' + req.headers.host, 'http://' + req.headers.host].includes(origin))
      return reject(403, 'Use a server client or the Inspector proxy.')
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST')
      return reject(405, 'Use Streamable HTTP POST.')
    }
    const server = createTools(session.user_id)
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined, enableJsonResponse: true
    })
    res.once('close', () => server.close().catch(() => {}))
    await server.connect(transport)
    await transport.handleRequest(req, res, req.body)
  } catch {
    if (!res.headersSent) reject(503, 'MCP unavailable. Check your connection and retry.')
    else res.end()
  }
}
