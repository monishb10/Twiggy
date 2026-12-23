// Catalogue portion labels share the same photograph of the base dish.
export function foodPhoto(name) {
  const base = name.replace(/ \((Regular|Large|Combo|Special)\)$/, '')
  return '/food/' + base.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/-$/,'') + '.webp'
}
