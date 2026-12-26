import { dishes, restaurants } from './catalogue.js'
import { dishQuery, ordinalIndex } from './catalogue-chat.js'

const cities = [...new Set(restaurants.map(r=>r.city))]
const cuisines = [...new Set(restaurants.map(r=>r.cuisine))]
const list = values => new Intl.ListFormat('en-IN').format(values)
const vocabulary = new Set(dishes.flatMap(d=>d.name.toLowerCase().split(' (')[0].split(' ')))
const variants = new Map(Object.entries({
  noddle:'noodles', noddles:'noodles', noodels:'noodles', noodle:'noodles', noodls:'noodles',
  biriyani:'biryani', biriani:'biryani', briyani:'biryani', biryanis:'biryani',
  dosai:'dosa', dosas:'dosa', dosaai:'dosa', dhosa:'dosa', idly:'idli', idlis:'idli',
  sambhar:'sambar', vadai:'vada', panir:'paneer', panneer:'paneer',
  chappathi:'chapati', dosaa:'dosa', iddli:'idli', idlli:'idli', idlii:'idli',
  manchuriyan:'manchurian', rasmalayi:'rasmalai', kichdi:'khichdi', upmaa:'upma', wada:'vada', idily:'idli'
}))

// Only an unambiguous, close catalogue word can replace a long token.
// Short terms need a known alias. Never run this on a cart or approval command.
function oneEdit(a,b) {
  if (Math.abs(a.length-b.length)>1) return false
  if (a.length<b.length) return oneEdit(b,a)
  let i=0
  while (i<b.length && a[i]===b[i]) i++
  if (a.length>b.length) return a.slice(i+1)===b.slice(i)
  return a.slice(i+1)===b.slice(i+1) ||
    (a[i]===b[i+1] && a[i+1]===b[i] && a.slice(i+2)===b.slice(i+2))
}
function spelling(token) {
  const word=token.toLowerCase()
  if (vocabulary.has(word)) return token
  if (variants.has(word)) return variants.get(word)
  if (word.length<5 || word.length>18) return token
  const matches=[...vocabulary].filter(w=>w.length>=5 && w[0]===word[0] && oneEdit(word,w))
  return matches.length===1 ? matches[0] : token
}

const moreResults = /^(?:(?:please )?(?:show|give|find|suggest)(?: me)? )?(?:(?:some )?more(?: options| dishes| results| restaurants)?|next(?: page| five| 5)?|other options|anything else|aur dikhao|vera enna irukku)(?: please)?[?!. ]*$/i
const unavailable = /\b(pizza|sushi|burgers?|pasta|sandwich(?:es)?|coffee|tea|ice cream|ramen|momos?|shawarma|tacos?|lasagna|parotta|chapati)\b/i
const everyday = /^(?:show (?:me )?(?:the )?available (?:dishes|food)|(?:what|which) (?:are |is )?(?:the )?(?:foods?|dishes|items|meals?|options) (?:are |is )?availables?(?: now| today)?|what(?:'s| is) available(?: to eat| now| today)?|what (?:can|should) i (?:eat|order)(?: now| today)?|what (?:food )?do you have|(?:i am|i'm|im) hungry|kya (?:khaun|milega|hai)|(?:khane|khaane) mein kya hai|enna (?:food )?irukku|pasikuthu|pasikkuthu)$/i
const morning = /^(?:(?:tell|show|give|suggest|get)(?: me)? |i (?:want|need) )?(?:(?:the |some )?(?:food|dishes|options) for (?:the |this )?morning|(?:morning|breakfast)(?: food| options| dishes)?|what (?:can|should) i eat (?:in the morning|for breakfast)|nashta|kaalai tiffin)$/i

export function readRequest(input) {
  let s=input.replace(/[.!? ]+$/,'').replace(/^(?:pls|plz|please) /i,'').replace(/ (?:pls|plz|please)$/i,'')
  if (/^(?:something sweet|sweet dishes|sweets|i (?:need|want) something sweet)$/i.test(s)) return {s:'desserts',local:true}
  if (/^(?:which|what) (?:restaurants?|places) (?:are )?(?:open|available)(?: right)?(?: now| today)?$/i.test(s))
    return {s:'show open restaurants',local:true}
  if (everyday.test(s)) return {s:'show available food',local:true}
  const availableIn=s.match(/^(.+?) in (bengaluru|bangalore|mumbai|chennai|hyderabad|delhi|pune)$/i)
  if (availableIn && everyday.test(availableIn[1])) return {s:'show available food in '+availableIn[2].replace(/bangalore/i,'Bengaluru'),local:true}
  if (morning.test(s)) return {s:'breakfast',local:true}
  if (moreResults.test(s)) return {s:'show more',local:true,more:true}
  s=s.replace(/\b(?:bangalore|bengalore)\b/gi,'Bengaluru')
    .replace(/\bne{2,}d+\b/gi,'need').replace(/\b(?:wantt+|waant+)\b/gi,'want')
    .replace(/\b(?:bre?akfast|break fast|morning food|subah ka nashta)\b/gi,'breakfast')
    .replace(/\b(?:teekha|tikha|kaaram|karama)\b/gi,'spicy')
    .replace(/\b(?:sasta|sasti)\b/gi,'affordable')
    .replace(/(?:₹\s*)?(\d+)\s*(?:rs|rupees)?\s+(?:ke andar|ke neeche|kulla|kul)\b/gi,'under $1')
    .replace(/\b(?:mujhe|mujko|enakku|enaku)\s+/i,'I need ')
    .replace(/\s+(?:chahiye|chahie|dikhao|venum|vendum|kaatu|kattu|irukka|iruka|hai kya)\b/gi,'')
    .replace(/\b(?:i'm craving|i am craving|im craving|i wanna eat|i feel like eating|can i get|do you have|is there|are there|i would like to have)\s+/i,'I need ')
    .replace(/\s+available$/i,'')
  // Preserve everything following an exclusion rather than guessing its spelling.
  const boundary=s.search(/\b(?:allerg\w*|without|avoid|no|free|bina|nahi|vendam|illama)\b/i)
  const end=boundary<0 ? s.length : boundary
  s=s.slice(0,end).replace(/\b[a-z]+\b/gi,spelling)+s.slice(end)
  const plain=s.toLowerCase().replace(/^(?:i (?:need|want|would like)|i'd like|find|show|suggest|get|recommend)(?: me)? (?:some |a |an |any |to eat )?/,'')
  const absent=plain.match(unavailable)?.[0]
  if (absent && !vocabulary.has(absent) && !dishQuery(s) && !/\b(?:menu|restaurants?|places|where)\b/i.test(s))
    return {s,unavailable:absent}
  const dish=plain.replace(/^(?:veg(?:etarian)?|jain|spicy|mild) /,'')
  return {s,local:!!plain && (plain===dishQuery(s) || dish===dishQuery(dish) || /^(?:food|vegetarian food|breakfast|lunch|dinner|desserts?|snacks?)$/.test(plain))}
}

// Answers are grounded in the displayed cards or the current authenticated cart.
export function foodAnswer(message, state, cart) {
  const q=message.toLowerCase().replace(/[?!. ]+$/,'')
  if (/^(?:(?:which|what) cities (?:do you (?:serve|deliver (?:in|to)|support)|are (?:available|supported))|where do you deliver|list (?:the )?(?:available )?cities)$/.test(q))
    return 'We deliver in '+list(cities)+'.'
  if (/^(?:(?:which|what) cuisines (?:do you (?:have|offer|serve)|are available)|list (?:all )?cuisines|show (?:me )?(?:the )?cuisines)$/.test(q))
    return 'You can search for '+list(cuisines)+'. Availability depends on your city and preferences.'
  if (/^(?:how many (?:items|dishes|things) (?:are (?:there )?in (?:my|the) cart|did i add)|cart count)$/.test(q)) {
    const count=cart.items.reduce((n,i)=>n+i.quantity,0)
    return 'You have '+count+' item'+(count===1?'':'s')+' in your cart. Total ₹'+cart.total+'.'
  }
  if (/^(?:how (?:is|do you (?:calculate|estimate)) (?:the )?(?:delivery time|eta)(?: calculated)?|what does city estimate mean)$/.test(q))
    return 'The estimate adds preparation time and travel from the restaurant to a reference point in your city. It can differ from delivery to your address.'
  if (/^(?:how (?:can|do) i (?:add|remove) (?:a dish|an item)|how do i (?:use|edit) (?:the |my )?cart)$/.test(q))
    return 'Try “add the first one”, “add the first two” or “remove the second one”. Ask to review your order before confirming.'
  if (/^(?:do you|can you) (?:deliver|ship)(?: food)? (?:to|in) ([a-z ]+)$/.test(q)) {
    const city=cities.find(c=>q.endsWith(' '+c.toLowerCase()) || c==='Bengaluru' && q.endsWith(' bangalore'))
    return city ? 'Yes, we deliver in '+city+'.' : 'Our available delivery cities are '+list(cities)+'.'
  }
  if (/^(?:how do i (?:see|check|track) my orders?|where (?:can i see|is) my order history)$/.test(q))
    return 'Open Orders to see your order history. Select an order to check its status and estimated delivery.'
  if (/^(?:how (?:do|can) i (?:reset|clear) (?:the |my )?chat|what does reset do)$/.test(q))
    return 'Use Reset chat to clear the conversation and temporary filters. Your saved profile and cart stay the same.'
  if (/\b(?:calories|macros|protein content|nutritional values?)\b/.test(q))
    return 'The menu doesn’t list nutrition values. I can check prices, dietary labels and listed allergens.'
  const shown=state.shown||[]
  if (/^(?:compare|what(?:'s| is) the difference between|which is (?:cheaper|faster|spicier))\b/.test(q)) {
    const positions=[...q.matchAll(/\b(first|second|third|fourth|fifth|[1-5](?:st|nd|rd|th)?)\b/g)]
      .map(m=>m[1].length===1 ? Number(m[1])-1 : ordinalIndex(m[1]))
    const pair=/\bfirst (?:two|2)\b/.test(q) || /^(?:compare both|compare them)$/.test(q) && shown.length===2 ? [0,1] : positions
    if (pair.length!==2 || pair[0]===pair[1] || !pair.every(i=>shown[i])) {
      if (shown.length && /\b(?:these|them|both|options?|dishes|first|second)\b/.test(q)) return 'Which two dish numbers should I compare?'
      return
    }
    const [a,b]=pair.map(i=>shown[i])
    const delta=Math.abs(a.price-b.price)
    const minutes=Math.abs(a.eta_minutes-b.eta_minutes)
    const cost=delta ? 'Option '+(pair[a.price<b.price?0:1]+1)+' costs ₹'+delta+' less.' : 'Both cost the same.'
    const eta=minutes ? 'Option '+(pair[a.eta_minutes<b.eta_minutes?0:1]+1)+' is estimated to arrive '+minutes+' min sooner.' : 'Both have the same estimated delivery time.'
    return cost+' '+eta+'\n'+pair.map(i=>{
      const d=shown[i]
      return (i+1)+'. '+d.name+' at '+d.restaurant+' · ₹'+d.price+' · '+d.eta_minutes+' min (estimate) · spice '+d.spice_level+'/5 · rating '+d.rating+'/5'
    }).join('\n')
  }
  if (/^(?:how much (?:are|for|would|will)|can i afford|what(?:'s| is) the (?:price|total|cost) (?:of|for)) (?:the )?first (?:two|2)(?: items| dishes| options)?(?: together| cost)?$/.test(q)) {
    if (shown.length<2) return 'Which two dishes should I check?'
    const amount=shown[0].price+shown[1].price
    const total=cart.total+amount
    return 'One of each costs ₹'+amount+'. Your cart would total ₹'+total+
      (total>cart.budget ? ', above your ₹'+cart.budget+' budget.' : ', within your ₹'+cart.budget+' budget.')
  }
  if (/\bingredients?\b/.test(q) && ordinalIndex(q)>=0 && shown[ordinalIndex(q)]) {
    const d=shown[ordinalIndex(q)]
    return 'I don’t have the full ingredient list for '+d.name+'. '+
      (d.allergens.length ? 'Listed allergens include '+list(d.allergens)+'.' : 'No allergens are listed.')+
      ' The menu cannot confirm that a dish is allergen-free.'
  }
  if (state.places?.length && /\b(?:restaurant|place)\b/.test(q) && /\b(?:open|rating|rated|cuisine|details)\b/.test(q) && !/\bmenu\b/.test(q) && ordinalIndex(q)>=0) {
    const r=state.places[ordinalIndex(q)]
    return r ? r.name+' serves '+r.cuisine+' in '+r.city+'. It is listed as open, rated '+r.rating+'/5. Matching dishes start at ₹'+r.from_price+'.' : 'Which restaurant from the list do you mean?'
  }
}
