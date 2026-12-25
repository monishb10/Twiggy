// Only unambiguous catalogue aliases belong here. Unknowns must reach the
// commerce validator so unsupported exclusions cannot turn into an empty list.
const aliases = new Map([
  ['peanuts','peanut'], ['groundnut','peanut'], ['groundnuts','peanut'],
  ['tree_nuts','tree_nut'], ['eggs','egg'], ['soya','soy'],
  ['soybean','soy'], ['soybeans','soy'], ['milk','dairy']
])

export function allergenLabel(value) {
  const label = value.trim().toLowerCase().replace(/[\s_-]+/g,'_')
    .replace(/^(?:no_|without_|free_of_)/,'').replace(/_free$/,'')
  return aliases.get(label) ?? label
}

// Recognise common explicit exclusions even when a planner omits its allergen
// array. The shopping service validates the union with the saved profile.
const labels = ['peanut','tree_nut','dairy','egg','soy','shellfish','gluten',...aliases.keys()]
const names = labels.sort((a,b)=>b.length-a.length).map(label=>label.replaceAll('_','[ _-]')).join('|')
const exclusion = new RegExp('\\b(?:no|without|avoid|allergic to|free of)\\s+('+names+')\\b|\\b('+names+')[ _-]free\\b','gi')

export function statedAllergens(message) {
  return Array.from(message.matchAll(exclusion),m=>allergenLabel(m[1] || m[2]))
}

export function withoutExclusions(message) {
  return message.replace(exclusion,' ')
}
