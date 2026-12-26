import React, { useLayoutEffect, useRef } from 'react'
import { X, ChevronDown } from 'lucide-react'

export const cities = ['Bengaluru','Mumbai','Delhi','Hyderabad','Pune','Chennai']
export const cuisines = ['South Indian','Chinese','Biryani','Street Food','Healthy','Desserts','North Indian','Seafood']
export const diets = {veg:'Vegetarian',jain:'Jain',eggetarian:'Eggetarian',nonveg:'Non-vegetarian'}
export const names = {veg:'Veg',egg:'Egg',nonveg:'Non-veg'}

export const clean = s => s.replaceAll('_',' ')

export async function api(path, method = 'GET', data) {
  const response = await fetch('/api/' + path, {
    method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data)
  })
  if (response.status === 401 && path === 'profile' && method === 'GET') return null
  const json = await response.json().catch(() => null)
  if (!response.ok || !json) throw Object.assign(new Error(json?.error || 'Could not load this. Please retry.'), {status:response.status,code:json?.code,city:json?.city})
  return json
}

export function Panel({ title, close, children, type = '' }) {
  const ref = useRef(null)
  useLayoutEffect(() => {
    const box = ref.current
    box.showModal()
    box.querySelector('[data-focus="true"]')?.focus()
    return () => box.close()
  }, [])
  return <dialog ref={ref} className={type} aria-label={title}
    onCancel={e => {e.preventDefault(); close()}}
    onClick={e => { if (e.target === ref.current) close() }}>
    <div className="panel">
      <button type="button" className="close icon" aria-label="Close" onClick={close}><X/></button>
      {children}
    </div>
  </dialog>
}

export function Select({ label, options, placeholder, ...props }) {
  return <label>{label}<span className="select">
    <select {...props}>{placeholder && <option value="">{placeholder}</option>}
      {Object.entries(options).map(([value,name]) => <option key={value} value={value}>{name}</option>)}
    </select><ChevronDown size={16}/>
  </span></label>
}

export const options = values => Object.fromEntries(values.map(v => [v,v]))
export function Allergens({value, change, focus}) {
  const labels = [...new Set(['peanut','tree_nut','dairy','egg','gluten','soy','shellfish',...value])]
  return <fieldset><legend>Allergens to avoid</legend><div className="wrap">
    {labels.map((a,i) => <button type="button" data-focus={focus && i===0} key={a} className="chip" aria-pressed={value.includes(a)}
      onClick={() => change(value.includes(a) ? value.filter(x => x !== a) : [...value,a])}>{clean(a)}</button>)}
  </div></fieldset>
}
