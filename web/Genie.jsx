import React, {useState,useEffect,useRef} from 'react'
import {Send, Sparkles, ShoppingBag} from 'lucide-react'
import {api} from './ui.jsx'
import './genie.css'

function Bill({data}) {
  return <div className="genieBill">{data.items.map(i=><div key={i.id}>
    <span>{i.quantity} × {i.name} · ₹{i.price} each</span><b>₹{i.price*i.quantity}</b>
  </div>)}<div><strong>Total</strong><strong>₹{data.total}</strong></div></div>
}
function Message({turn}) {
  return <article>
    <p className="question">{turn.message}</p>
    <p>{turn.reply}</p>
    {turn.shown?.map((d,i)=><div className="genieOption" key={d.id}>
      <strong>{i+1}. {d.name} · ₹{d.price}</strong>
      <div>{d.restaurant} · {d.veg_type} · Spice {d.spice_level}/5</div>
      <div>{d.allergens.length?'Allergens: '+d.allergens.join(', '):'No allergens listed.'}</div>
      <small>{d.eta_minutes} min · City estimate · {d.id}</small>
    </div>)}
    {turn.pending && <div className="genieOption"><b>Order preview</b><Bill data={turn.pending}/>
      <small>Expires {new Date(turn.pending.expires_at).toLocaleTimeString()}
      {turn.pending.requires_extra_confirmation && ' · Two approvals required'}</small></div>}
    {!!turn.trace.length && <details><summary>{turn.trace.length} tool {turn.trace.length===1?'call':'calls'} {turn.ms!=null && '· '+turn.ms+' ms'}</summary>
      {turn.trace.map((t,i)=><div key={i}>{t.name.replaceAll('_',' ')} · {t.ok?'OK':'Failed'} · {t.ms} ms</div>)}
      {Object.entries(turn.usage||{}).map(([step,u])=><div key={step}>{u.model} · {step} · {u.total} tokens</div>)}
    </details>}
  </article>
}

export function Genie({cart,updateCart,reload,city}) {
  const [chat,setChat]=useState(null), [draft,setDraft]=useState(''), [error,setError]=useState('')
  const [active,setActive]=useState(null)
  const log=useRef(null)
  useEffect(()=>{
    api('genie').then(setChat).catch(err=>setError(err.message))
    window.addEventListener('focus',reload)
    return ()=>window.removeEventListener('focus',reload)
  },[])
  useEffect(()=>{if(log.current) log.current.scrollTop=log.current.scrollHeight},[chat,active])
  async function submit(message) {
    if (!chat || active || !message.trim()) return
    setDraft('');setError('')
    setActive({message,reply:'',trace:[]})
    try {
      const r=await fetch('/api/genie',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({message,version:chat.version||'',city})})
      if (!r.ok) throw new Error((await r.json()).error)
      const reader=r.body.pipeThrough(new TextDecoderStream()).getReader()
      let buf='',finished=false
      while(true) {
        const {done,value}=await reader.read()
        if(done) break
        const lines=(buf+value).split('\n')
        buf=lines.pop()
        for (const line of lines) {
          const e=JSON.parse(line)
          if (e.cart) updateCart(e.cart)
          if (e.text) setActive(a=>({...a,reply:a.reply+e.text}))
          if (e.tool) setActive(a=>({...a,trace:[...a.trace,e.tool],running:''}))
          if (e.running) setActive(a=>({...a,running:e.running}))
          if (e.done) {
            finished=true
            const turns=/^reset( chat)?$/i.test(message.trim()) ? [] : (chat.turns||[]).slice(-11)
            setChat({...chat,version:e.version,turns:[...turns,e.turn],filters:e.filters})
          }
        }
      }
      if (!finished) throw new Error('Connection lost. Reload to check your cart before retrying.')
    } catch(err) {setError(err.message);reload()}
    finally {setActive(null)}
  }
  const pending=chat?.turns?.at(-1)?.pending
  return <div className="genieGrid">
    <section className="genieChat">
      <div className="spread"><h1><Sparkles/> Genie</h1>
        <button className="link" disabled={!chat||!!active} onClick={()=>submit('reset')}>Reset chat</button></div>
      <small>{chat?.configured===false?'Basic commands · Gemini is not connected':'Your saved food preferences apply'}</small>
      {!!chat?.filters?.allergens?.length && <small role="status">Excluded until you reset chat · {chat.filters.allergens.map(a=>a.replaceAll('_',' ')).join(', ')}</small>}
      <div className="genieLog" ref={log} role="log">
        {!chat?.turns?.length && !active && <><h2>Hi! How can I help with your food order today?</h2>
          <p>Find dishes, change your cart or review an order.</p>
          {['Spicy vegetarian food under ₹300, no peanuts, within 30 minutes','Find dosa','View cart'].map(s=>
            <button key={s} className="chip" disabled={!chat} onClick={()=>submit(s)}>{s}</button>)}</>}
        {chat?.turns?.map((t,i)=><Message key={i} turn={t}/>)}
        {active && <><Message turn={active}/><small>{active.running?.replaceAll('_',' ')||'Thinking'}…</small></>}
        {pending&&!active && <div className="wrap"><button className="primary" onClick={()=>submit('yes')}>
          {pending.extra?'Confirm extra approval':'Yes, confirm'} · ₹{pending.total}</button>
          <button className="chip" onClick={()=>submit('no')}>No</button></div>}
      </div>
      {error && <p role="alert">{error}</p>}
      <form onSubmit={e=>{e.preventDefault();submit(draft)}}>
        <input aria-label="Message Genie" value={draft} onChange={e=>setDraft(e.target.value)}
          placeholder="Ask Genie…" maxLength={600} required/>
        <button className="primary" aria-label="Send message" disabled={!chat||!!active}><Send/></button>
      </form>
    </section>
    <section className="cart"><h2><ShoppingBag/>Your cart</h2>
      {cart ? <><Bill data={cart}/><p>₹{cart.budget-cart.total} remaining</p>
        {cart.warning && <p role="alert">{cart.warning}</p>}
        {!!cart.items.length && <button className="primary" disabled={!chat||!!active||!!cart.warning} onClick={()=>submit('Preview order')}>Review order</button>}</> : 'Loading cart…'}
      <a className="browseLink" href="/cart">Open cart</a>
    </section>
  </div>
}
