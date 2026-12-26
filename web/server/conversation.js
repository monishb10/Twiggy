import { dishQuery, namedRestaurant, ordinalIndex } from './catalogue-chat.js'
import { restaurants } from './catalogue.js'

export const welcome = 'Hi! How can I help with your food order today?'
export const unrelated = 'Sorry, I cannot help you with this.'
const help = 'I can find dishes and restaurants, check listed allergens, update your cart and track an order. What would you like to do?'
const greeting = /^(?:h+i+|h+e+l+o+|he+y+|hai+|hi there|hey there|good (?:morning|afternoon|evening|day)|namaste|vanakkam|வணக்கம்|hola|how are you|how are you doing|what’s up|what's up)(?: (?:there|genie|buddy|bro|twiggy(?: genie)?|how are you(?: doing)?))?$/iu
const prefix = /^(?:hi+|he+l+o+|hey+|hai+|namaste|vanakkam|good (?:morning|afternoon|evening))(?:[ ,]+(?:there|genie|twiggy(?: genie)?))?[,!.?\s]+/iu
const cuisines = [...new Set(restaurants.map(r=>r.cuisine.toLowerCase()))]

// A greeting is a complete turn. Strip a salutation only to interpret the
// remaining request. The original, unmodified message still controls approval.
export function conversation(message) {
  const clean = message.normalize('NFKC').replace(/[\p{Extended_Pictographic}\p{Emoji_Modifier}\uFE0F\u200D]/gu,' ')
    .replace(/[,!?.\s]+/g,' ').trim()
  if (greeting.test(clean) || (!clean && /👋|🙏/.test(message))) return {reply:welcome}
  const s = message.trim().replace(prefix,'').replaceAll('’', "'").trim()
  const plain = s.replace(/[!.?\s]+$/g,'').trim()
  if (/^(?:thanks(?: a lot)?|thank you(?: so much)?|thank you genie|thanks genie|thx)$/i.test(plain)) return {reply:'You’re welcome!'}
  if (/^(?:bye|goodbye|good night|see you)$/i.test(plain)) return {reply:'Goodbye! Enjoy your meal.'}
  if (/^(?:help|who are you|what(?:'s| is) your name|what can you do|can you help(?: me)?|how (?:does (?:this|genie) work|can you help(?: me)?))$/i.test(plain)) return {reply:help}
  if (/^how (?:do|can) I (?:order|(?:place|make) an? order|order food)(?: here)?$/i.test(plain))
    return {reply:'Find a dish, say “add the first one”, then ask to review your order. I’ll show the total and wait for your confirmation.'}
  if (/^(?:how (?:do|can) I (?:edit|change|update|set) (?:my )?(?:allergies|allergens|diet|budget|address|food preferences))$/i.test(plain))
    return {reply:'Open Profile, edit your delivery details or food preferences, then save your changes.'}
  if (/^(?:how (?:do|can) I )?cancel (?:an?|my|the)(?: food)? order$/i.test(plain))
    return {reply:'Open Orders, select the order and choose Cancel before preparation starts.'}
  // Plain arithmetic is unrelated. Numbered items require an explicit cart destination.
  const numbered = s.match(/^add\s+(?:items?\s+|options?\s+)?([1-5])\s*(?:and|&|,)\s*([1-5])\s+(?:to|in|into)\s+(?:(?:my|the)\s+)?cart[!. ]*$/i)
  if (numbered) {
    const positions=['','first','second','third','fourth','fifth']
    return {request:'add '+positions[numbered[1]]+' and '+positions[numbered[2]]+' to my cart'}
  }
  if (/\b(?:weather|forecast|cricket|football|stock market|prime minister|president|capital of|lyrics|numbers|letters?|paragraph|sentence|equation|planets?|code in|javascript|maths?|movie|song|poem|joke|horoscope|recipe|programming|python script|source code|timer|alarm|wallpaper|background|parcel|train tickets?|flight tickets?)\b/i.test(s) ||
      /^(?:calculate|solve|translate|(?:show me )?how to draw|write (?:me )?(?:a|an|some|code)|how (?:do|can) I (?:cook|make|prepare) (?!an? order|my order))\b/i.test(s) ||
      /^(?:what(?:'s| is) )?(?:add )?\d+\s*(?:[+*/×÷=-]|plus|minus|times|and)\s*\d+/i.test(s))
    return {reply:unrelated}
  return {request:s}
}

// Basic mode must never treat arbitrary text as an empty catalogue query.
// This also distinguishes real refinements from unrelated turns after a search.
export function orderingContext(s) {
  return /\b(?:food|dishes|dish|meals?|lunch|dinner|breakfast|snacks?|desserts?|eat|eating|hungry|craving|restaurants?|menus?|cafes?|eateries|cuisines?|orders?|checkout|cart|basket|delivery|eta|allerg\w*|contains?|ingredients?|spicy|mild|spice|vegan|veg|vegetarian|nonveg|eggetarian|jain|peanuts?|dairy|soy|gluten|shellfish|eggs?|biryanis|dosas|D\d{4}|R\d{3})\b/i.test(s) ||
    /^(?:actually )?(?:under|below|within|less than|up to|cheaper|cheapest|affordable|budget|more options|show more)\b/i.test(s) ||
    /\b(?:rating|price|cost|open|cheapest|fastest|afford|less spicy)\b/i.test(s) && /\b(?:it|that|this|these|those|one)\b/i.test(s) ||
    /\b(?:pizza|sushi|burgers?|pasta|sandwich|coffee|tea|ice cream)\b/i.test(s) ||
    cuisines.some(c=>s.toLowerCase().includes(c)) || ordinalIndex(s)>=0 || !!dishQuery(s) || !!namedRestaurant(s)
}

// With one cart item, only an explicit reference may stand in for its name.
// In particular, "set it to 2 pm" and "remove it from the photo" aren't edits.
export function implicitCartTarget(message) {
  const s = message.replace(/^(?:(?:can|could|would) you |please )+/i,'').replace(/(?: please)?[.!? ]*$/i,'')
  return /^(?:make|set|change) (?:it|that|(?:the )?(?:quantity|qty)|(?:its|the item's) quantity) (?:to )?(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)(?: (?:portions?|servings?))?$/i.test(s) ||
    /^remove (?:it|that one|this one|the item)(?: from (?:my |the )?cart)?$/i.test(s) ||
    /^(?:swap|replace) (?:it|that one|this one|the item) (?:with|for) /i.test(s)
}

// An ordinal on its own may be about text, a file, etc. Require an actual
// item-selection phrase before interpreting it as a cart instruction.
export function selectionEdit(message) {
  const s = message.replace(/^(?:(?:can|could|would) you |please )+/i,'')
    .replace(/(?: please)?[!.? ]*$/i,'')
  return /^(?:add|remove) (?:(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten) (?:of )?)?(?:the )?(?:(?:first|second|third|fourth|fifth|\d(?:st|nd|rd|th))(?: (?:one|dish|item|option))?|(?:option|item|number) [1-9]|it|that one|this one)(?: (?:to|in|into|from) (?:my |the )?cart)?$/i.test(s)
}

// Match whole commands only. "First two" selects positions, whereas
// "two of the first" belongs to the ordinary single-item quantity path.
export function groupSelection(message, shown) {
  const phrase = message.toLowerCase().trim().replace(/\s+/g,' ')
    .replace(/^(?:(?:can|could|would) you |please )+/,'')
    .replace(/(?:,? (?:please|pls|plz))?[!.? ]*$/,'')
  const selection = phrase.match(/^add (?:the )?(.+?)(?: (?:to|in|into) (?:my |the )?(?:cart|basket))?$/)?.[1]
  if (!selection) return
  const prefix = selection.match(/^(?:first|1st|top) (two|three|four|five|\d+)(?: (?:dishes|items|options|ones|results))?$/)
  if (prefix) {
    const count = ({two:2,three:3,four:4,five:5})[prefix[1]] ?? Number(prefix[1])
    return count >= 2 && count <= shown.length ? shown.slice(0,count) : []
  }
  if (/^both(?: (?:of them|dishes|items|options))?$/.test(selection))
    return shown.length===2 ? shown : []
  const pair = selection.match(/^(first|second|third|fourth|fifth|1st|2nd|3rd|4th|5th) (?:and|&) (?:the )?(first|second|third|fourth|fifth|1st|2nd|3rd|4th|5th)(?: (?:dishes|items|options|ones))?$/)
  if (pair) {
    const a = shown[ordinalIndex(pair[1])], b = shown[ordinalIndex(pair[2])]
    return a && b && a.id!==b.id ? [a,b] : []
  }
}
