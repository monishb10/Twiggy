// Exercise the installed Google SDK with local response fixtures. No key or network.
import assert from 'node:assert/strict'
import {gemini} from './server/gemini.js'
import {respond} from './server/genie.js'

const usage={}, chunks=[], operations=[]
const body = (part,total)=>JSON.stringify({
  candidates:[{content:{role:'model',parts:[part]}}],
  usageMetadata:{promptTokenCount:total-2,candidatesTokenCount:2,totalTokenCount:total}
})
const original=globalThis.fetch
let requests=0
globalThis.fetch=async (url,init)=>{
  requests++
  const input=JSON.parse(init.body)
  assert.ok(!init.body.includes('dummy-key'))
  assert.equal(input.tools[0].functionDeclarations[0].name,'request_food_action')
  if (requests===1) {
    assert.equal(input.toolConfig.functionCallingConfig.mode,'ANY')
    return new Response(body({functionCall:{name:'request_food_action',args:{action:'search',query:'dosa'}}},32),
      {headers:{'Content-Type':'application/json'}})
  }
  assert.equal(input.contents.at(-1).parts[0].functionResponse.name,'request_food_action')
  const data=['yes','!'].map(t=>'data: '+body({text:t},50)+'\n\n').join('')
  return new Response(data,{headers:{'Content-Type':'text/event-stream'}})
}
try {
  const state={pending:{confirmation_id:'not-usable'}}
  await respond({state,message:'Suggest breakfast',city:'Bengaluru',cart:{items:[]},
    model:gemini('dummy-key',usage),write:t=>chunks.push(t),
    call:async (name,args)=>{
      operations.push(name)
      assert.equal(args.q,'dosa')
      return {results:[{id:'D0008',name:'Dosa'}]}
    }})
  assert.deepEqual(chunks,['yes','!'])
  assert.deepEqual(operations,['search_restaurants'])
  assert.equal(state.pending,undefined)
  assert.equal(usage.plan.total,32)
  assert.equal(usage.reply.total,50)
  console.log('PASS Google SDK fixture: function call, streamed chunks, usage, no model approval')
} finally {globalThis.fetch=original}

// Even a mistaken planner with the last recommendation in context cannot authorize a write.
for (const proposed of ['add','set','remove','swap','preview','place_order','cancel_order']) {
  for (const message of ['hi','What happens when I add this?', 'Is the second one vegetarian?', 'the second one']) {
    const calls=[]
    const state={shown:[{id:'D0008',name:'Masala Dosa',allergens:[]}]}
    await respond({state,message,city:'Bengaluru',cart:{items:[],total:0},
      model:{choose:async()=>({action:proposed,dish_id:'D0008'})}, write:()=>{},
      call:async name=>{calls.push(name)}})
    assert.deepEqual(calls,[],message+' / '+proposed)
  }
}
console.log('PASS greeting, informational and ambiguous turns cannot authorize planner writes')
