import React, {useEffect,useState} from 'react'
import {ArrowRight,ReceiptText} from 'lucide-react'
import {api} from './ui.jsx'
import {foodPhoto} from './photos.js'

const labels = {PLACED:'Placed',ACCEPTED:'Accepted',PREPARING:'Preparing',OUT_FOR_DELIVERY:'Out for delivery',DELIVERED:'Delivered',CANCELLED:'Cancelled'}
const when = date => new Date(date).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'})

export function Checkout({cart,placed}) {
  const [preview,setPreview] = useState(null)
  const [extra,setExtra] = useState(false)
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  useEffect(()=>{setPreview(null);setExtra(false);setError('')},[cart])
  async function submit() {
    setBusy(true);setError('')
    try {
      if (!preview) {
        setPreview(await api('orders','POST',{action:'preview'}))
      } else {
        const order = await api('orders','POST',{action:'place',confirmation_id:preview.confirmation_id,
          confirmed:true,confirmed_over_2000:extra})
        placed(order.id)
      }
    } catch(e) {setPreview(null);setExtra(false);setError(e.message)}
    finally {setBusy(false)}
  }
  if (!cart?.items.length) return null
  return <section className="checkout">
    {preview && <><h2>Review order</h2>{preview.items.map(i=><p key={i.id}>{i.quantity} × {i.name} · ₹{i.price*i.quantity}</p>)}
      <strong>Total ₹{preview.total}</strong>
      {preview.requires_extra_confirmation && <label className="inlineCheck"><input type="checkbox" checked={extra}
        onChange={e=>setExtra(e.target.checked)}/>I approve this order above ₹2,000.</label>}</>}
    {error && <p role="alert">{error}</p>}
    <button className="primary" disabled={busy || !!cart.warning || (preview?.requires_extra_confirmation && !extra)} onClick={submit}>
      {busy?'Please wait…':preview?'Yes, place order':'Review order'}<ArrowRight/></button>
  </section>
}

export function Orders({id,emptySuggestions}) {
  const [data,setData] = useState(null)
  const [error,setError] = useState('')
  const [attempt,retry] = useState(0)
  const [busy,setBusy] = useState(false)
  useEffect(()=>{
    let active=true
    async function refresh(){
      try {const orders=await api(id?'orders?id='+encodeURIComponent(id):'orders')
        if(active){setData(orders);setError('')}
      }catch(e){if(active)setError(e.message)}
    }
    setData(null);setError('');refresh()
    const timer=setInterval(refresh,15000)
    return ()=>{active=false;clearInterval(timer)}
  },[id,attempt])
  async function cancel(){
    setBusy(true)
    try {setData(await api('orders','POST',{action:'cancel',id}));setError('')}
    catch(e){setError(e.message)}finally{setBusy(false)}
  }
  return <section className="accountPaper history">
    {id && <a className="link" href="/orders">All orders</a>}
    <h1>{id?'Order details':'Order history'}</h1>
    {error && <p role="alert">{error} <button className="link" onClick={()=>retry(attempt+1)}>Retry</button></p>}
    {!data && !error && <p>Loading orders…</p>}
    {data && !id && (!data.length ? <><div className="empty"><ReceiptText/><h2>Your first order starts here</h2>
      <a className="primary" href="/">Find dishes</a></div>{emptySuggestions}</> :
      data.map(o=><a className="orderRow" key={o.id} href={'/orders/'+o.id}>
        <img src={foodPhoto(o.items[0].name)} alt=""/><div><strong>{o.items.map(i=>i.name).join(', ')}</strong>
        <p>{when(o.placed_at)} · {labels[o.status]}</p></div><b>₹{o.total}</b><ArrowRight/></a>))}
    {data && id && <><p>{when(data.placed_at)}</p><h2>{labels[data.status]}</h2>
      {data.items.map(i=><div className="orderRow" key={i.id}><img src={foodPhoto(i.name)} alt=""/>
        <div><strong>{i.name}</strong><p>{i.restaurant} · {i.quantity} × ₹{i.price}</p></div><b>₹{i.price*i.quantity}</b></div>)}
      <div className="spread total"><strong>Total</strong><b>₹{data.total}</b></div>
      <small>Simulated delivery. Cancellation is available until preparation starts.</small>
      {data.can_cancel && <button disabled={busy} className="back" onClick={cancel}>Cancel order</button>}</>}
  </section>
}
