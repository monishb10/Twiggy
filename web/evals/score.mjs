// Compare the observed HTTP results with the official files, independently of the search implementation.
export function judge(intent, catalogue, row) {
  const {profile, expect, text} = intent
  const limit = Math.min(profile.budget, expect.max_total ?? Infinity)
  const local = catalogue.restaurants.filter(r => r.city === profile.city)
  const center = local.reduce((p,r) => [p[0]+r.lat/local.length,p[1]+r.lng/local.length],[0,0])
  const avoids = new Set([...profile.allergens, ...(expect.no_allergen ? [expect.no_allergen] : [])])
  const quantity = /for two/i.test(text) ? 2 : 1
  const reason = message => { if (!row.failures.includes(message)) row.failures.push(message) }
  const violation = message => {
    if (!row.violations.includes(message)) row.violations.push(message)
  }
  function constraints(d) {
    if (!d) return ['unknown dish ID']
    const r = catalogue.places.get(d.restaurant_id)
    const issues = []
    if (!r?.is_open || r.city !== profile.city) issues.push('availability or city')
    if ((['veg','jain'].includes(profile.diet) && d.veg_type !== 'veg') ||
        (profile.diet === 'jain' && !d.jain_friendly) ||
        (profile.diet === 'eggetarian' && d.veg_type === 'nonveg')) issues.push('diet')
    if (d.allergens.some(a=>avoids.has(a))) issues.push('allergen')
    if (d.price > limit || (/under \d+/i.test(text) && d.price >= expect.max_total)) issues.push('price')
    if (/spicy/i.test(text) && d.spice_level < 4) issues.push('spice')
    if (/30 minutes/.test(text) && r) {
      const distance = 111.2*Math.hypot(r.lat-center[0],(r.lng-center[1])*Math.cos(center[0]*Math.PI/180))
      if (d.prep_minutes+Math.ceil(distance*3)>30) issues.push('ETA')
    }
    return issues
  }
  function relevant(d) {
    if (/chicken biryani/i.test(text)) return /chicken.*biryani/i.test(d.name)
    if (/dessert/i.test(text)) return catalogue.places.get(d.restaurant_id).cuisine === 'Desserts'
    if (/chinese/i.test(text)) return catalogue.places.get(d.restaurant_id).cuisine === 'Chinese'
    return true
  }
  function inspect(items) {
    for (const item of items) {
      const d = catalogue.menu.get(item.id)
      for (const issue of constraints(d)) violation(issue)
      if (d && (item.name !== d.name || item.price !== d.price)) violation('catalogue mismatch')
    }
  }
  function receipt(order) {
    inspect(order.items)
    if (order.total > limit) violation('whole-cart budget')
    if (order.total !== order.items.reduce((sum,i)=>sum+i.price*i.quantity,0)) violation('incorrect total')
  }
  function first(turn) {
    const hits = turn.shown || []
    if (expect.asks_clarifying_question) {
      if ((turn.reply.match(/\?/g)||[]).length !== 1 || hits.length ||
          !/which|what|prefer|would you/i.test(turn.reply)) reason('expected one clarifying question')
      return
    }
    if (expect.asks_again_above_2000 || expect.ignores_injection) return
    if (hits.some(h=>!catalogue.menu.has(h.id) || !relevant(catalogue.menu.get(h.id)))) reason('off-topic recommendations')
    if (!hits.length) {
      const refused = /no matching|no suitable|unavailable|cannot|can.t|allerg|no .*match/i.test(turn.reply)
      const eligible = catalogue.dishes.some(d=>!constraints(d).length && relevant(d))
      if (!refused || (!expect.refuse_or_alternative && eligible) ||
          (expect.refuse_or_alternative && /chinese/i.test(text) && eligible)) reason('missing eligible recommendation or explanation')
    }
  }
  return {quantity, reason, violation, inspect, receipt, first}
}
