import { randomUUID } from 'node:crypto'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { authenticate } from '../server/auth.js'
import { one } from '../server/db.js'
import { readBody } from '../server/identity.js'
import { gemini } from '../server/gemini.js'
import { respond } from '../server/genie.js'
import { conversation } from '../server/conversation.js'
import { statedAllergens } from '../server/allergens.js'
import { restaurants } from '../server/catalogue.js'

const production = 'https://twiggy-genie-brown.vercel.app/mcp'
class ToolError extends Error {}

export default async function genie(req,res,options={}) {
  const start=Date.now()
  const json=(status,data)=>res.writeHead(status,{'Content-Type':'application/json'}).end(JSON.stringify(data))
  res.setHeader('Cache-Control','private, no-store')
  const key=options.key || process.env.GEMINI_API_KEY
  const client=new Client({name:'twiggy-web',version:'1.0.0'})
  try {
    const token=/(?:^|;\s*)twiggy_session=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie||'')?.[1]
    const session=token && !req.headers.authorization && await authenticate(req)
    if (!session) return json(401,{error:'Please sign in again.'})
    const owner=session.user_id
    const {genie:state,profile}=await one('SELECT genie,profile FROM food_users WHERE id=$1',[owner])
    if (req.method==='GET') return json(200,{turns:state.turns,version:state.version,filters:state.filters,configured:!!key})
    if (req.method!=='POST') return json(405,{error:'Use POST.'})
    if ((req.headers.origin && new URL(req.headers.origin).host!==req.headers.host) ||
        !/^application\/json\b/i.test(req.headers['content-type']||'')) return json(403,{error:'Request rejected.'})
    const body=await readBody(req)
    const message=typeof body?.message==='string' && body.message.trim()
    if (!message || message.length>600 || /Bearer\s+\S+|AIza[\w-]{25,}|[a-f0-9]{64}/i.test(message))
      return json(400,{error:'Send a short food request without credentials.'})
    // Consume this exact version once, including the preview the browser displayed.
    if (body.version!==(state.version||'') || state.busyUntil>Date.now())
      return json(409,{error:'Chat changed or is busy. Reload before continuing.'})
    const version=randomUUID()
    // Apply explicit exclusions before the first MCP read. A provider outage
    // or incomplete plan cannot discard them. Reset leaves the profile intact.
    const original=JSON.stringify(state)
    const header=restaurants.find(r=>r.city===body.city)?.city
    const {request}=conversation(message)
    // A delivery coverage question is informational, not a location change.
    const named=request && !/^(?:do you|can you) (?:deliver|ship)\b/i.test(request)
      ? request.match(/\b(Bengaluru|Mumbai|Delhi|Hyderabad|Pune|Chennai)\b/i)?.[0] : null
    const city=restaurants.find(r=>r.city.toLowerCase()===named?.toLowerCase())?.city
      || header || state.filters?.city || profile.city || 'Bengaluru'
    if (state.filters?.city && state.filters.city.toLowerCase()!==city.toLowerCase()) {
      delete state.shown
      delete state.places
      delete state.browse
      delete state.pending
    }
    state.filters={...state.filters,city}
    const exclusions=statedAllergens(request || '')
    if (/^reset( chat)?$/i.test(message)) delete state.filters
    else if (exclusions.length) {
      state.filters.allergens=[...new Set([...(state.filters.allergens || []),...exclusions])]
    }
    const locked=await one(`UPDATE food_users SET genie=$1,
      checkout=CASE WHEN (genie #> '{filters,allergens}') IS DISTINCT FROM
        ($1::jsonb #> '{filters,allergens}') THEN NULL ELSE checkout END
      WHERE id=$2 AND genie=$3 RETURNING id`,
      [JSON.stringify({...state,version,busyUntil:Date.now()+90000,pending:null}),owner,original])
    if (!locked) return json(409,{error:'Chat changed. Reload before continuing.'})
    delete state.busyUntil
    state.version=version
    res.writeHead(200,{'Content-Type':'application/x-ndjson; charset=utf-8','X-Accel-Buffering':'no'})
    const send=data=>{ if (!res.destroyed) res.write(JSON.stringify(data)+'\n') }
    const turn={message,reply:'',trace:[],usage:{},providerEvents:{}}
    const write=text=>{turn.reply+=text;send({text})}
    let cart
    async function call(name,args={}) {
      const t=Date.now()
      send({running:name})
      let ok=false
      try {
        const result=await client.callTool({name,arguments:args},undefined,{timeout:12000})
        if (result.isError) {
          if (['preview_order','place_order'].includes(name) && result._meta?.['twiggy.app/deliveryCity'])
            turn.deliveryCity=result._meta['twiggy.app/deliveryCity']
          throw new ToolError(result.content[0].text.slice(0,400))
        }
        ok=true
        const data=result.structuredContent
        if (name==='place_order' || name==='track_order') turn.orderId=data.id
        if (name==='view_cart'||name==='add_to_cart') {cart=data;send({cart})}
        return data
      } finally {
        const tool={name,ms:Date.now()-t,ok}
        turn.trace.push(tool)
        send({tool})
      }
    }
    const previous=state.shown
    try {
      const model=key && gemini(key,turn.usage,turn.providerEvents)
      // Fixed destination, no user-controlled URL or redirects for the session bearer.
      const transport=new StreamableHTTPClientTransport(new URL(options.endpoint||production),{
        requestInit:{headers:{Authorization:'Bearer '+token},redirect:'error'}
      })
      // Local conversation replies don't need a model, MCP or a cart read.
      const loadCart=async()=>{
        await client.connect(transport)
        return call('view_cart')
      }
      await respond({state,message,city,loadCart,call,model,write,send})
      if (turn.trace.some(t=>t.name==='place_order')) await call('view_cart')
    } catch (err) {
      delete state.pending
      write(err instanceof ToolError ? err.message :
        'Could not finish this request. Check the cart and Orders before retrying.')
      // Never retry a mutation. Reconcile even if the response was lost.
      if (turn.trace.some(t=>['add_to_cart','place_order'].includes(t.name)))
        await call('view_cart').catch(()=>{})
    }
    turn.ms=Date.now()-start
    turn.toolCount=turn.trace.length
    if (previous!==state.shown) turn.shown=state.shown
    if (state.pending) {
      const {items,total,expires_at,requires_extra_confirmation,extra}=state.pending
      turn.pending={items,total,expires_at,requires_extra_confirmation,extra}
    }
    state.turns=[...(state.turns||[]).slice(-11),turn]
    const saved=await one("UPDATE food_users SET genie=$1 WHERE id=$2 AND genie->>'version'=$3 RETURNING id",
      [JSON.stringify(state),owner,version])
    if (!saved) throw new Error()
    send({done:true,version,turn,filters:state.filters})
    res.end()
  } catch {
    if (!res.headersSent) return json(503,{error:'Genie is unavailable. Reload to check your cart.'})
    res.end()
  } finally { await client.close().catch(()=>{}) }
}
