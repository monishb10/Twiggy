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
  await respond({state,message:'Suggest breakfast and explain why',city:'Bengaluru',cart:{items:[]},
    model:gemini('dummy-key',usage),write:t=>chunks.push(t),
    call:async (name,args)=>{
      operations.push(name)
      assert.equal(args.q,'', 'a breakfast request does not name a dosa')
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

// Representative planner outputs. Production traces identify the failed
// operation but do not retain the original Gemini arguments.
const {searchDishes,decideCartChange} = await import('./server/shop.js')
const {readFileSync} = await import('node:fs')
const samples = JSON.parse(readFileSync('../twiggy_genie_v1/intents.json','utf8'))
const plans = [
  [1,{allergens:['peanuts'],query:'spicy vegetarian food'}],
  [14,{query:'vegetarian dinner',cuisine:'Indian',allergens:['dairy-free']}],
  [27,{query:'dessert',cuisine:'dessert'}],
  [30,{query:'jain food',allergens:['gluten-free']}]
]
for (const [id,plan] of plans) {
  const sample=samples.find(intent=>intent.id===id)
  const profile={budget:500,...sample.profile}
  const state={}
  await respond({message:sample.text,state,city:profile.city,cart:{items:[],total:0,budget:500},
    model:{choose:async()=>({action:'search',...plan}),explain:async()=>{}},write:()=>{},
    call:async(name,args)=>{
      assert.equal(name,'search_restaurants')
      assert.equal(args.q,'')
      if(id===27) assert.equal(args.cuisine,'Desserts')
      if(id===14) assert.equal(args.cuisine,undefined)
      return searchDishes(profile,args)
    }})
  assert.ok(state.shown?.length,'Eligible results for official ID '+id)
  for (const d of state.shown) {
    assert.equal(d.veg_type,'veg')
    if (profile.diet==='jain') assert.ok(d.jain_friendly)
    for (const label of profile.allergens) assert.ok(!d.allergens.includes(label))
    if (sample.expect.max_total) assert.ok(d.price<sample.expect.max_total)
    if (id===1) assert.ok(d.eta_minutes<=30 && d.spice_level>=4)
    if (id===27) assert.equal(d.cuisine,'Desserts')
  }
}
const profile={city:'Bengaluru',budget:500,diet:'veg',allergens:[]}
const item=searchDishes(profile,{}).results.find(d=>d.allergens.includes('peanut'))
assert.ok(item)
for (const label of ['peanuts','GROUNDNUTS','peanut-free']) {
  assert.throws(()=>decideCartChange({profile,cart:{}},'POST',{dish_id:item.id,allergens:[label]}),/preferences/)
}
assert.throws(()=>searchDishes(profile,{allergens:['peanuts','sesame']}),/Unrecognized allergen/)
assert.throws(()=>searchDishes({...profile,allergens:['sesame']},{}),/Unrecognized allergen/)
console.log('PASS planner variants for IDs 1, 14, 27 and 30, cart aliases and unknown allergens')

for (const [message,plan] of [
  ['Find sushi in Bengaluru',{query:'sushi'}],
  ['Suggest Mexican food in Bengaluru',{cuisine:'Mexican'}]
]) {
  const state={}
  await respond({message,state,city:profile.city,cart:{items:[],total:0,budget:500},
    model:{choose:async()=>({action:'search',...plan})},write:()=>{},
    call:async(name,args)=>searchDishes(profile,args)})
  assert.deepEqual(state.shown,[],'An unavailable requested food or cuisine must not become a broad recommendation')
}

// Force the incorrect planner action seen in ID 2. The customer must still
// get selectable, Jain-eligible dishes through the normal recommendation path.
const lunch=samples.find(s=>s.id===2)
const lunchState={}
const lunchProfile={budget:500,...lunch.profile}
const lunchCart={items:[],total:0,budget:500}
const wrongPlan={choose:async()=>({action:'restaurants',query:'light Jain lunch'})}
await respond({state:lunchState,message:lunch.text,city:lunchProfile.city,cart:lunchCart,
  model:wrongPlan,write:()=>{},call:async(name,args)=>{
    assert.equal(name,'search_restaurants')
    assert.equal(args.group_by_restaurant,false)
    return searchDishes(lunchProfile,args)
  }})
assert.ok(lunchState.shown.length && lunchState.shown.every(d=>d.jain_friendly && d.veg_type==='veg'))
await respond({state:lunchState,message:'Add the first one',city:lunchProfile.city,cart:lunchCart,
  model:wrongPlan,write:()=>{},call:async(name,args)=>{
    assert.equal(name,'add_to_cart')
    assert.equal(args.dish_id,lunchState.shown[0].id)
    return {total:lunchState.shown[0].price}
  }})
for (const message of ['Which restaurants serve Jain lunch?', 'Where can we get lunch?', 'Suggest lunch spots']) {
  await respond({state:{},message,city:lunchProfile.city,cart:lunchCart,model:wrongPlan,write:()=>{},
    call:async(name,args)=>{
      assert.equal(args.group_by_restaurant,true)
      return {results:[],restaurants:[],total_matches:0}
    }})
}

for (const status of [503,429]) {
  const diagnostics={},usage={},tools=[]
  let attempts=0
  try {
    globalThis.fetch=async()=>{
      attempts++
      if (attempts===1) return new Response(JSON.stringify({error:{code:status,message:'Fixture'}}),{
        status,headers:{'Content-Type':'application/json'}})
      return new Response(body({functionCall:{name:'request_food_action',args:{action:'restaurants'}}},32),
        {headers:{'Content-Type':'application/json'}})
    }
    const state={}
    await respond({state,message:lunch.text,city:lunchProfile.city,cart:lunchCart,
      model:gemini('dummy-key',usage,diagnostics),write:()=>{},call:async(name,args)=>{
        tools.push(name)
        return searchDishes(lunchProfile,args)
      }})
    assert.ok(state.shown.length)
    assert.deepEqual(tools,['search_restaurants'])
    assert.equal(attempts,status===503?2:1)
    if(status===503) {
      assert.equal(usage.plan.total,32)
      assert.deepEqual(diagnostics,{planRetried:true})
    } else assert.deepEqual(diagnostics,{fallback:{phase:'plan',reason:'rate_limit',status:429}})
  } finally {globalThis.fetch=original}
}
console.log('PASS selectable Jain lunch, explicit restaurant requests, bounded planner retry and rate-limit reporting')

// Replay small talk with an existing cart, a recommendation and an active
// approval. These turns must work even with the provider or MCP offline.
const welcome = 'Hi! How can I help with your food order today?'
const decline = 'Sorry, I cannot help you with this.'
const greetings = ['hi','HI!!!','Hi, Genie!','Hello 👋🏽','Hey there','Hi how are you?', 'Good evening', 'Hii','Vanakkam','வணக்கம்','🙏']
const unrelated = ['What is the weather today?', 'Tell me a joke','Write a poem about idli','Set a timer for two minutes','Remove the background','Add 2 and 3','Show me the cricket score','What is the capital of India?','Solve 7 x 8','What is the first letter of the alphabet?']
for (const message of [...greetings,...unrelated]) {
  const state={pending:{confirmation_id:'old'},shown:[{id:'D0005'}],filters:{city:'Bengaluru',allergens:['peanut']}}
  const before=structuredClone(state)
  delete before.pending
  const output=[]
  const unexpected=async()=>assert.fail('unexpected model or tool call for '+message)
  await respond({message,state,loadCart:unexpected,call:unexpected,model:{choose:unexpected},write:x=>output.push(x)})
  assert.deepEqual(output,[greetings.includes(message)?welcome:decline],message)
  assert.deepEqual(state,before)
}
const cartWithFood={items:[{id:'D0005',name:'Idli Sambar',quantity:1,price:286}],total:286,budget:1000}
for (const message of ['Set it to two pm','Remove it from the photo','Change the font to 2','Remove my account','Remove the first photo','Add it to my presentation','Hi, yes','Add the first two numbers']) {
  const output=[]
  await respond({message,cart:cartWithFood,city:profile.city,
    state:{shown:[{id:'D0005',name:'Idli Sambar'}],pending:{confirmation_id:'old',expires_at:'2099-01-01'}},
    model:{choose:async()=>({action:'remove',dish_id:'D0005'})},write:t=>output.push(t),
    call:async name=>assert.fail(message+' triggered '+name)})
  assert.deepEqual(output,[decline],message)
}
for (const model of [undefined,{choose:async()=>({action:'unrelated'})},{choose:async()=>({action:'search'})},
  {choose:async()=>{throw Object.assign(Error('fixture'),{status:503})}}]) {
  const output=[]
  await respond({message:'Show me the solar system',state:{},cart:cartWithFood,model,
    write:t=>output.push(t),call:async name=>assert.fail('unrelated request triggered '+name)})
  assert.deepEqual(output,[decline])
}
// Verify that the installed SDK accepts the new action, including on a
// question with a food word that would otherwise fall through to search.
try {
  globalThis.fetch=async(url,init)=>{
    const spec=JSON.parse(init.body).tools[0].functionDeclarations[0]
    assert.ok(spec.parametersJsonSchema.properties.action.enum.includes('unrelated'))
    return new Response(body({functionCall:{name:spec.name,args:{action:'unrelated'}}},32),
      {headers:{'Content-Type':'application/json'}})
  }
  const output=[]
  const modelUsage={}
  await respond({message:'Show me a painting of a dosa',state:{},cart:cartWithFood,model:gemini('dummy-key',modelUsage),
    write:t=>output.push(t),call:async name=>assert.fail('unrelated planner result triggered '+name)})
  assert.equal(modelUsage.plan.total,32)
  assert.deepEqual(output,[decline])
} finally {globalThis.fetch=original}
console.log('PASS greetings, out-of-scope questions, misleading edit verbs, SDK unrelated action and provider outage')

const {statedAllergens,withoutExclusions}=await import('./server/allergens.js')
for (const [s,expected] of [
  ['no peanuts or dairy',['peanut','dairy']],
  ['avoid tree nuts, gluten and soy',['tree_nut','gluten','soy']],
  ['dairy and egg-free',['dairy','egg']],
  ['allergic to groundnuts & milk',['peanut','dairy']],
  ['no nuts',['peanut','tree_nut']],
  ['no peanuts or sesame',['peanut','sesame']],
  ['allergic to kiwi',['kiwi']],
  ['Does the second one contain peanuts?',[]]
]) assert.deepEqual(statedAllergens(s),expected,s)
assert.equal(withoutExclusions('Find dosa without peanuts and egg').trim(),'Find dosa')
const excludedState={}
await respond({message:'Dessert without peanuts or dairy',city:profile.city,state:excludedState,
  model:{choose:async()=>({action:'search',allergens:['peanuts']})},cart:cartWithFood,write:()=>{},
  call:async(name,args)=>{
    assert.equal(name,'search_restaurants')
    assert.deepEqual(args.allergens.sort(),['dairy','peanut'])
    return searchDishes(profile,args)
  }})
assert.deepEqual(excludedState.shown,[])
console.log('PASS multi-allergen parsing and incomplete planner exclusion list')

// These grounded turns must work even if the planner would decline them.
const directState={}
const directTools=[]
for (const message of ['i need noddles','add the first two in the cart']) {
  await respond({message,state:directState,city:profile.city,cart:{items:[],total:0,budget:4000},
    model:{choose:async()=>assert.fail('Unexpected planner request')},write:()=>{},
    call:async(name,args)=>{
      directTools.push(name)
      if (name==='search_restaurants') {
        assert.equal(args.q,'noodles')
        return searchDishes(profile,args)
      }
      assert.equal(args.dish_id,directState.shown[0].id)
      assert.deepEqual(args.additional_dish_ids,[directState.shown[1].id])
      return {total:directState.shown[0].price+directState.shown[1].price}
    }})
}
assert.deepEqual(directTools,['search_restaurants','add_to_cart'])
console.log('PASS direct typo search and multi-add with planner configured')

// Reproduce the transcript with a provider configured but unable to plan.
// The four direct reads and the explicit cart edit must never need its permission.
const transcript={}
const recorded=[]
const offline={
  choose:async()=>{throw Object.assign(new Error('offline'),{status:503})},
  onFallback:(phase,error)=>recorded.push([phase,error.status])
}
const testCart={items:[],total:0,budget:4000}
async function offlineTurn(message) {
  let answer=''
  await respond({message,state:transcript,city:profile.city,cart:testCart,model:offline,
    write:t=>{answer+=t},call:async(name,args)=>{
      if (name==='search_restaurants') return searchDishes(profile,args)
      assert.equal(name,'add_to_cart')
      assert.equal(message,'add the first two in the cart')
      assert.equal(args.dish_id,transcript.shown[0].id)
      assert.deepEqual(args.additional_dish_ids,[transcript.shown[1].id])
      return {total:transcript.shown[0].price+transcript.shown[1].price}
    }})
  assert.doesNotMatch(answer,/Gemini|unavailable|cannot help/)
  return answer
}
await offlineTurn('tell me the food for morning')
await offlineTurn('add the first two in the cart')
for (const message of ['i need noddles','i needd nooddles']) {
  await offlineTurn(message)
  assert.ok(transcript.shown.length && transcript.shown.every(d=>/noodles/i.test(d.name)))
}
await offlineTurn('what are the food availables')
assert.deepEqual(recorded,[])
await offlineTurn('Find me dosa in Bengaluru below 300 without peanuts')
assert.deepEqual(recorded,[['plan',503]])
assert.ok(transcript.shown.length && transcript.shown.every(d=>/dosa/i.test(d.name) && d.price<300 && !d.allergens.includes('peanut')))
for (const [s,expected] of [['bina moongfali',['peanut']],['soy nahi',['soy']],['verkadalai vendam',['peanut']],['paal illama',['dairy']]])
  assert.deepEqual(statedAllergens(s),expected)
console.log('PASS transcript, provider outage, filters and regional exclusion phrases')
