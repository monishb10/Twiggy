// Only unambiguous catalogue aliases belong here. Unknowns must reach the
// commerce validator so unsupported exclusions cannot turn into an empty list.
const aliases = new Map([
  ['peanuts','peanut'], ['groundnut','peanut'], ['groundnuts','peanut'],
  ['tree_nuts','tree_nut'], ['eggs','egg'], ['soya','soy'],
  ['soybean','soy'], ['soybeans','soy'], ['milk','dairy'],
  ['moongfali','peanut'], ['verkadalai','peanut'], ['doodh','dairy'], ['paal','dairy']
])

export function allergenLabel(value) {
  const label = value.trim().toLowerCase().replace(/[\s_-]+/g,'_')
    .replace(/^(?:no_|without_|free_of_)/,'').replace(/_free$/,'')
  return aliases.get(label) ?? label
}

// Parse a whole list so "no peanuts or dairy" cannot degrade to just
// "no peanuts" if the provider omits a field or basic mode is active.
const labels = ['peanut','tree_nut','dairy','egg','soy','shellfish','gluten',...aliases.keys(),
  // These have no separate catalogue field. Keep them so validation blocks
  // the request, rather than silently treating them as safe.
  'sesame','mustard','celery','fish','almonds','cashews','walnuts','lupin','sulfites','sulphites','nuts','nut','wheat']
const names = labels.sort((a,b)=>b.length-a.length).map(label=>label.replaceAll('_','[ _-]')).join('|')
const term = '(?:'+names+')\\b'
const separator = '(?:\\s*[,/&]\\s*(?:(?:and|or)\\s+)?|\\s+(?:and|or)\\s+)'
const list = term+'(?:'+separator+term+')*'
const exclusion = new RegExp(
  '\\b(?:no|without|avoid|allergic to|free of|allergy to|bina)\\s+('+list+')'+
  '|\\b('+list+')[ _-](?:free|nahi|nahin|vendam|venam|illama|illamal)\\b'+
  '|\\b(?:allergic to|allergy to)\\s+([a-z][a-z-]*)\\b','gi')
const word = new RegExp('\\b'+term,'gi')

export function statedAllergens(message) {
  const avoid = new Set()
  for (const m of message.matchAll(exclusion)) {
    if (m[3]) avoid.add(allergenLabel(m[3]))
    else for (const name of (m[1] || m[2]).match(word)) {
      const label = allergenLabel(name)
      if (label==='nuts' || label==='nut') {
        avoid.add('peanut')
        avoid.add('tree_nut')
      } else avoid.add(label)
    }
  }
  return [...avoid]
}

export function withoutExclusions(message) {
  return message.replace(exclusion,' ')
}
