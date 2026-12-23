const base = process.argv[2] || 'http://127.0.0.1:4185'
const get = async path => {
  const response = await fetch(base+'/api/'+path)
  if (!response.ok) throw new Error('Unexpected HTTP status '+response.status)
  return response.json()
}
const menu = await get('restaurants/R001/menu?eta=1')
const guest = await get('discover?city=Bengaluru&q=mysore%20masala%20dosa')
const filtered = await get('discover?city=Bengaluru&diet=veg&allergens=peanut&max_price=300')
const empty = await get('discover?city=Bengaluru&max_price=1')
const first = menu.dishes.find(d=>d.id==='D0001')
if (menu.dishes.length!==25 || first.price!==343 || !guest.results.some(d=>d.id===first.id && d.eta_minutes===first.eta_minutes)
  || !filtered.results.length || filtered.results.some(d=>d.price>300 || d.veg_type!=='veg' || d.allergens.includes('peanut'))
  || empty.results.length) throw new Error('Discovery or ETA mismatch')
console.log('PASS guest discovery, filters, empty results and R001 menu estimates')
