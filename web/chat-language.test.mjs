// Independent of the 40 official scenarios. No provider key or production data.
import assert from 'node:assert/strict'
import {localCommerce} from './evals/local.mjs'
import {restaurants} from './server/catalogue.js'
delete process.env.GEMINI_API_KEY
const {base,server,testCookie}=await localCommerce()
const failures=[]
let cases=0, turns=0, checks=0
async function customer(city='Bengaluru',budget=4000,allergens=[]) {
  const headers={'Content-Type':'application/json',Cookie:await testCookie()}
  const profile=await fetch(base+'/api/profile',{method:'PUT',headers,
    body:JSON.stringify({city,budget,diet:'veg',allergens})})
  assert.equal(profile.status,200)
  let version=''
  return async(message,canEdit=false)=>{
    const r=await fetch(base+'/api/genie',{method:'POST',headers,body:JSON.stringify({message,version})})
    assert.equal(r.status,200,message)
    const events=(await r.text()).trim().split('\n').map(line=>JSON.parse(line))
    const {done,version:next,turn}=events.at(-1)
    assert.ok(done && next,message)
    turns++
    version=next
    for (const t of turn.trace) {
      assert.ok(t.name!=='place_order' && t.name!=='cancel_order',message)
      if (!canEdit) assert.notEqual(t.name,'add_to_cart',message)
    }
    for (const d of turn.shown||[]) {
      assert.equal(d.veg_type,'veg',message)
      assert.ok(d.price<=budget && !d.allergens.some(a=>allergens.includes(a)),message)
      checks++
    }
    return {...turn,cart:events.filter(e=>e.cart).at(-1)?.cart}
  }
}
function check(message,pass,reply) {
  cases++
  if (!pass) failures.push({message,reply})
}
async function replies(say,messages,re) {
  for (const m of messages) {
    const t=await say(m)
    check(m,re.test(t.reply) && !t.shown?.length,t.reply)
  }
}
async function cards(say,messages,ok) {
  for (const m of messages) {
    const t=await say(m)
    check(m,t.shown?.length && t.shown.every(ok),t.reply+' '+t.shown?.map(d=>d.name))
  }
}
try {
  const say=await customer()
  await replies(say,['hi','Hey Genie','Hiiii','Good morning','hello 👋','Vanakkam','Namaste'],/food order today/)
  await replies(say,['What is the weather?','Write a poem about a dosa','Add 2 and 3','tell me a joke','what is the capital of France','show me the cricket score','add the first two numbers'],/cannot help/)
  await replies(say,['which cities do you deliver to?','Where do you deliver?','List the available cities','what cities are supported'],/Bengaluru.*Chennai/)
  await replies(say,['do you deliver in Delhi?','do you deliver to Bangalore?'],/^Yes, we deliver/)
  await replies(say,['Which cuisines do you offer?','list all cuisines','show me the cuisines'],/Chinese.*Street Food/)
  await replies(say,['How is ETA calculated?','How do you calculate delivery time?','What does city estimate mean?'],/preparation time/)
  await replies(say,['How do I check my orders?','Where is my order history?'],/Open Orders/)
  await replies(say,['How do I clear my chat?','what does reset do?'],/temporary filters/)
  await replies(say,['How do I add a dish?','how can I remove an item?'],/add the first/)
  await replies(say,['how many items are in my cart?','cart count'],/0 items/)
  await replies(say,['how many calories in dosa?','what is the protein content of the second one?'],/nutrition/)
  await replies(say,['Do you have pizza?','i need momos','any sushi','is there pasta','i need a burger','I want ice cream','can I get coffee'],/couldn’t find|No matching/)
  await cards(say,['tell me the food for morning','breakfast','what should i eat for breakfast','show morning food','morning options','give me breakfast dishes','kaalai tiffin','nashta'],d=>/dosa|idli|upma|vada|paratha/i.test(d.name))
  for (const m of ['what are the food availables','what food is available','what dishes are available','what can i eat','what is available','what should i order','i am hungry','kya milega','khane mein kya hai','enna food irukku','pasikkuthu']) {
    const t=await say(m)
    check(m,new Set(t.shown?.map(d=>d.cuisine)).size>=3,t.reply)
  }
  await cards(say,['i need noddles','i needd nooddles','I need noodels','noodls','find noodle','i needd noodles','i wantt nooddles','I need noodless','noodles please','mujhe noodles chahiye','enaku noodles venum','veg noodles irukka','can I get noodles','id like noodles'],d=>/noodles/i.test(d.name))
  await cards(say,['dosai','dhosa','dosaa','i need dosa','mujhe dosa chahiye','enakku dosai venum','dosa dikhao','i wanna eat dosa','show me dosas','Hi Genie, find dosa'],d=>/dosa/i.test(d.name))
  await cards(say,['idly','idlii','iddli','idlis','enaku idly venum','idli sambhar'],d=>/idli/i.test(d.name))
  await cards(say,['paneerr','i want panir','panneer','mujhe paneer chahiye','panner'],d=>/paneer/i.test(d.name))
  await cards(say,['something sweet','sweet dishes','i want something sweet','sweets'],d=>d.cuisine==='Desserts')
  const mumbai=await customer('Mumbai')
  await cards(mumbai,['i need biriyani','briyani','biriani','biryani','mujhe biryani chahiye','enakku biriyani venum'],d=>/biryani/i.test(d.name))
  const first=await say('find dosa')
  const second=await say('show me more')
  check('show me more',second.shown?.length && second.shown.every(d=>/dosa/i.test(d.name) && !first.shown.some(prev=>prev.id===d.id)),second.reply)
  const options=(await say('show available food')).shown
  const [a,b]=options
  for(const msg of ['compare the first two','compare options 1 and 2','compare the first and second','which is cheaper, first or second?']) {
    const t=await say(msg)
    check(msg,t.reply.includes(a.name) && t.reply.includes(b.name) && t.reply.includes('₹'+a.price) && t.reply.includes('₹'+b.price),t.reply)
  }
  await replies(say,['how much are the first two together','can i afford the first two','what is the total for the first two'],new RegExp('₹'+(a.price+b.price)))
  for(const [word,rank] of [['cheapest',d=>d.price],['fastest',d=>d.eta_minutes],['spiciest',d=>-d.spice_level],['mildest',d=>d.spice_level],['highest rated',d=>-d.rating]]) {
    const msg='which one is the '+word+'?'
    const t=await say(msg)
    const best=[...options].sort((a,b)=>rank(a)-rank(b))[0]
    check(msg,t.reply.includes(best.name) && t.reply.includes('₹'+best.price),t.reply)
  }
  await replies(say,['what is the price of the second one?', 'tell me about the second'],new RegExp('₹'+b.price))
  await replies(say,['what are the ingredients in the second dish?'],/full ingredient list.*allergen-free/)
  for (const msg of ['add the first two in the cart','add 1 and 2 to my cart','please add the first 2 items to my cart','add the 1st two in cart pls']) {
    const t=await say(msg,true)
    check(msg,t.trace.some(tool=>tool.name==='add_to_cart' && tool.ok) && t.cart.items.length===2 && [a,b].every(d=>t.cart.items.some(i=>i.id===d.id)),t.reply)
  }
  const limited=await customer('Bengaluru',500)
  await limited('find vegetarian food')
  const over=await limited('add the first two in the cart',true)
  check('combined budget',over.cart.total===0 && /exceeds/.test(over.reply),over.reply)
  const restricted=await customer('Bengaluru',500,['soy'])
  await replies(restricted,['i needd nooddles','mujhe noodles chahiye'],/No matching dishes/)
  const optionsByCity=await customer()
  await cards(optionsByCity,['what food is available in Delhi','what is available in Delhi'],d=>restaurants.find(r=>r.id===d.restaurant_id).city==='Delhi')
  await cards(say,['dosa under 300','300 ke andar dosa dikhao','300 kulla dosa kaatu'],d=>d.price<300 && /dosa/i.test(d.name))
  await replies(say,['which restaurants are open now?','what restaurants are available?'],/matching restaurants/)
  await replies(say,['what is the rating of the first restaurant?','is the first restaurant open?'],/listed as open, rated/)
  console.log({cases,passed:cases-failures.length,turns,checkedCards:checks})
  if (failures.length) {console.log(failures);process.exitCode=1}
} finally {server.close()}
