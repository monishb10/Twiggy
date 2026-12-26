import React, {useState,useEffect,useLayoutEffect,useRef} from 'react'
import {Activity, ArrowRight, Clock3, Flame, Plus, RotateCcw, Send, ShoppingBag, Sparkles, Utensils} from 'lucide-react'
import {api, clean, names, Panel} from './ui.jsx'
import {EmptyBag} from './Artwork.jsx'
import {foodPhoto} from './photos.js'
import './genie.css'

function Bill({data}) {
  return <div className="genieBill">{data.items.map(i=><div key={i.id}>
    <span>{i.quantity} × {i.name}<small>₹{i.price} each</small></span><b>₹{i.price*i.quantity}</b>
  </div>)}<div><strong>Total</strong><strong>₹{data.total}</strong></div></div>
}

// Keep the live MCP trace available for inspection, outside the conversation.
function ActivityPanel({turns,close}) {
  return <Panel title="Chat activity" type="genieActivity" close={close}>
    <h2>Chat activity</h2>
    <p>Tool calls for this conversation, newest message first.</p>
    {!turns.length && <p>No messages yet.</p>}
    {turns.slice().reverse().map((turn,index)=><section key={turns.length-index}>
      <h3>{turn.message}</h3>
      {turn.ms!=null && <small>{turn.ms} ms total</small>}
      {turn.trace?.map((tool,i)=><div key={i}>
        <span>{clean(tool.name)}</span><b>{tool.ok?'OK':'Failed'} · {tool.ms} ms</b>
      </div>)}
      {turn.running && <div>{clean(turn.running)}…</div>}
      {!turn.running && !turn.trace?.length && turn.ms!=null && <div>No tools used</div>}
      {Object.entries(turn.usage||{}).map(([step,u])=><small key={step}>
        {u.model} · {step} · {u.total} tokens
      </small>)}
    </section>)}
  </Panel>
}

function Welcome({submit}) {
  return <div className="genieWelcome">
    <div className="geniePhotos" aria-hidden="true">
      {['Pani Puri','Masala Dosa','Paneer Biryani'].map(name=><img key={name} src={foodPhoto(name)} alt=""/>)}
    </div>
    <h2>What are you craving?</h2>
    <p>Tell me your budget, food preferences or a favourite dish.</p>
    <div className="wrap">
      <button className="chip" onClick={()=>submit('Find dosa under ₹300')}><Utensils/>Dosa under ₹300</button>
      <button className="chip" onClick={()=>submit('Find spicy vegetarian food')}><Flame/>Spicy vegetarian</button>
      <button className="chip" onClick={()=>submit('Find food within 30 minutes')}><Clock3/>Within 30 min</button>
    </div>
  </div>
}

function DishOption({dish:d,number,add}) {
  return <div className="genieOption">
    <div className="genieThumb"><img loading="lazy" alt="" src={foodPhoto(d.name)}/><b>{number}</b></div>
    <div className="genieInfo">
      <div><strong>{d.name}</strong><b>₹{d.price}</b></div>
      <span>{d.restaurant}</span>
      <div className="genieMeta">
        <span className={'diet '+d.veg_type}><i/>{names[d.veg_type]||d.veg_type}</span>
        <span><Clock3/>{d.eta_minutes} min · City estimate</span>
        <span><Flame/>Spice {d.spice_level}/5</span>
      </div>
      <small>{d.allergens.length?'Allergens: '+clean(d.allergens.join(', ')):'No allergens listed.'}</small>
    </div>
    {add && <button aria-label={'Add '+d.name+' from '+d.restaurant} onClick={()=>add('Add '+d.name+' · '+d.id)}>
      <Plus/>Add
    </button>}
  </div>
}

function Message({turn,add}) {
  return <article>
    <p className="question">{turn.message}</p>
    <div className="genieResponse">
      <span className="genieAvatar" aria-hidden="true"><Sparkles/></span>
      <div>
        {turn.reply ? <p>{turn.reply}</p> :
          <span className="genieTyping" role="status"><span className="sr">Genie is typing</span><i/><i/><i/></span>}
        {turn.shown?.map((d,i)=><DishOption key={d.id} dish={d} number={i+1} add={add}/>)}
        {turn.pending && <div className="genieReceipt"><b>Order preview</b><Bill data={turn.pending}/>
          <small>Expires {new Date(turn.pending.expires_at).toLocaleTimeString()}
          {turn.pending.requires_extra_confirmation && ' · Two approvals required'}</small></div>}
      </div>
    </div>
  </article>
}

function LiveCart({cart,review,disabled}) {
  return <section className="cart">
    <h2><ShoppingBag/>Your cart</h2>
    {cart ? <>
      {!cart.items.length && <div className="genieEmpty">
        <EmptyBag/><h3>Your cart is empty</h3><p>Add a dish from Genie to get started.</p>
      </div>}
      <Bill data={cart}/>
      <div className="genieBudget">
        <div><b>₹{cart.budget-cart.total} left</b><span>₹{cart.budget} budget</span></div>
        <progress aria-label="Budget used" max={cart.budget || 1} value={cart.total}/>
      </div>
      {cart.warning && <p role="alert">{cart.warning}</p>}
      {!!cart.items.length && <button className="primary" disabled={disabled||!!cart.warning} onClick={review}>Review order</button>}
    </> : <p>Loading cart…</p>}
    <a className="browseLink" href="/cart">Open cart <ArrowRight/></a>
  </section>
}
export function Genie({cart,updateCart,reload,city}) {
  const [chat,setChat]=useState(null), [draft,setDraft]=useState(''), [error,setError]=useState('')
  const [active,setActive]=useState(null)
  const [activity,setActivity]=useState(false)
  const log=useRef(null)
  const streaming=!!active
  useEffect(()=>{
    api('genie').then(setChat).catch(err=>setError(err.message))
    window.addEventListener('focus',reload)
    return ()=>window.removeEventListener('focus',reload)
  },[])
  // Scroll once per new turn, not on every streamed token. Keep approvals in view.
  useLayoutEffect(()=>{
    const box=log.current
    const latest=box.querySelector('article:last-of-type')
    if (!latest) return
    const top=latest.getBoundingClientRect().top-box.getBoundingClientRect().top+box.scrollTop
    box.scrollTop=chat?.turns?.at(-1)?.pending && !streaming ? box.scrollHeight : top-12
  },[chat,streaming])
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
  const turns=chat?.turns || []
  const busy=!chat || streaming
  return <div className="genieGrid">
    <section className="genieChat" aria-label="Chat with Genie">
      <div className="genieHeader">
        <span className="genieAvatar"><Sparkles/></span>
        <div><h1>Genie</h1>
          <small>{chat?.configured===false?'Basic mode · Food preferences apply':'Your saved food preferences apply'}</small>
        </div>
        <button aria-label="Chat activity" aria-haspopup="dialog" title="Chat activity" onClick={()=>setActivity(true)}>
          <Activity/><span>Activity</span>
        </button>
        <button aria-label="Reset chat" title="Reset chat" disabled={busy} onClick={()=>submit('reset')}>
          <RotateCcw/><span>Reset chat</span>
        </button>
      </div>
      {!!chat?.filters?.allergens?.length && <small className="genieAvoid" role="status">
        Excluded until you reset chat · {clean(chat.filters.allergens.join(', '))}
      </small>}
      <div className="genieLog" ref={log} role="log" aria-label="Conversation" tabIndex="0">
        {!chat && !error && <p>Loading chat…</p>}
        {chat && !turns.length && !active && <Welcome submit={submit}/>}
        {turns.map((t,i)=><Message key={i} turn={t} add={!busy && !pending && i===turns.length-1 ? submit : null}/>)}
        {active && <Message turn={active}/>}
        {pending&&!active && <div className="genieApproval wrap">
          <button className="primary" onClick={()=>submit('yes')}>
            {pending.extra?'Confirm extra approval':'Yes, confirm'} · ₹{pending.total}</button>
          <button className="chip" onClick={()=>submit('no')}>No</button>
        </div>}
      </div>
      {error && <p role="alert">{error}</p>}
      <form onSubmit={e=>{e.preventDefault();submit(draft)}}>
        <input aria-label="Message Genie" value={draft} onChange={e=>setDraft(e.target.value)}
          placeholder="Message Genie…" maxLength={600} required/>
        <button className="primary" aria-label="Send message" disabled={busy||!draft.trim()}><Send/></button>
      </form>
    </section>
    <LiveCart cart={cart} disabled={busy} review={()=>{
      // On mobile the cart sits below the transcript.
      log.current.closest('.genieChat').scrollIntoView({block:'nearest'})
      submit('Preview order')
    }}/>
    {activity && <ActivityPanel turns={active?[...turns,active]:turns} close={()=>setActivity(false)}/>}
  </div>
}
