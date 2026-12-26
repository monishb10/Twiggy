import React, {useEffect,useState} from 'react'
import {ArrowRight,Check,ChevronRight,ReceiptText,ShoppingBag} from 'lucide-react'
import {api} from './ui.jsx'
import {foodPhoto} from './photos.js'
import {Cart} from './Shop.jsx'
import {DeliveryPanel,DeliverySummary} from './Delivery.jsx'
import './orders.css'

const labels = {PLACED:'Placed',ACCEPTED:'Accepted',PREPARING:'Preparing',OUT_FOR_DELIVERY:'Out for delivery',DELIVERED:'Delivered',CANCELLED:'Cancelled'}
const when = date => new Date(date).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'})

function Checkout({cart,placed,busy:editing,deliverySaved}) {
  const [deliveryCity,setDeliveryCity]=useState('')
  const [preview,setPreview] = useState(null)
  const [extra,setExtra] = useState(false)
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  // A profile save also refreshes the cart. Keep its fresh preview if the lines are identical.
  // MCP and REST serialize the same fields in different orders.
  const contents=JSON.stringify([cart?.items.map(i=>[i.id,i.quantity,i.price]),cart?.warning])
  useEffect(()=>{setPreview(null);setExtra(false);setError('')},[contents])
  async function review() {
    setPreview(null);setExtra(false);setBusy(true);setError('')
    try {setPreview(await api('orders','POST',{action:'preview'}))}
    catch(e) {
      if (e.code==='DELIVERY_REQUIRED') setDeliveryCity(e.city)
      else setError(e.message)
    } finally {setBusy(false)}
  }
  async function submit() {
    if (!preview) return review()
    setBusy(true);setError('')
    try {
      const order = await api('orders','POST',{action:'place',confirmation_id:preview.confirmation_id,
        confirmed:true,confirmed_over_2000:extra})
      placed(order.id)
    } catch(e) {setPreview(null);setExtra(false);setError(e.message)}
    finally {setBusy(false)}
  }
  if (!cart?.items.length) return null
  return <section className="checkout">
    {deliveryCity && <DeliveryPanel city={deliveryCity} close={()=>setDeliveryCity('')}
      saved={next=>{setDeliveryCity('');deliverySaved(next);review()}}/>}
    {preview && <><h2>Review order</h2>
      <DeliverySummary delivery={preview.delivery} edit={()=>setDeliveryCity(preview.delivery.city)}/>
      {preview.items.map(i=><p key={i.id}>{i.quantity} × {i.name} · ₹{i.price*i.quantity}</p>)}
      <strong>Total ₹{preview.total}</strong>
      {preview.requires_extra_confirmation && <label className="inlineCheck"><input type="checkbox" checked={extra}
        onChange={e=>setExtra(e.target.checked)}/>I approve this order above ₹2,000.</label>}</>}
    {error && <p role="alert">{error}</p>}
    <button className="primary" disabled={busy || editing || !!cart.warning || (preview?.requires_extra_confirmation && !extra)} onClick={submit}>
      {busy?'Please wait…':preview?'Yes, place order':'Review order'}<ArrowRight/></button>
  </section>
}


const stages = ['PLACED','ACCEPTED','PREPARING','OUT_FOR_DELIVERY','DELIVERED']
const money = value => '₹'+value.toLocaleString('en-IN')

function OrderStatus({status}) {
  return <span className={'orderStatus '+status}>{labels[status]}</span>
}

function HistoryCard({order}) {
  const {id,items,placed_at,status,total} = order
  const restaurants = [...new Set(items.map(i=>i.restaurant))]
  return <a className="historyCard" href={'/orders/'+id}>
    <img src={foodPhoto(items[0].name)} loading="lazy" alt=""/>
    <div className="orderSummary">
      <h2>{restaurants.join(' · ')}</h2>
      <p>{items.map(i=>i.quantity+' × '+i.name).join(', ')}</p>
      <time dateTime={placed_at}>{when(placed_at)}</time>
    </div>
    <div className="orderAmount"><OrderStatus status={status}/><strong>{money(total)}</strong></div>
    <ChevronRight aria-hidden="true"/>
  </a>
}

function OrderDetails({order,busy,cancel}) {
  const current=stages.indexOf(order.status)
  return <>
    <div className="orderReference">
      <div><strong>Order #{order.id.slice(0,8).toUpperCase()}</strong>
        <time dateTime={order.placed_at}>{when(order.placed_at)}</time>
      </div>
      <div role="status"><OrderStatus status={order.status}/></div>
    </div>
    {current>=0 && <ol className="orderProgress" aria-label="Delivery progress">
      {stages.map((stage,i)=><li key={stage} className={i<=current?'reached':''}
        aria-current={current===i?'step':undefined}>
        <span>{i<=current && <Check aria-hidden="true"/>}</span>{labels[stage]}
      </li>)}
    </ol>}
    <DeliverySummary delivery={order.delivery} status={order.status}/>
    {order.items.map(i=><div className="orderItem" key={i.id}>
      <img src={foodPhoto(i.name)} alt=""/>
      <div><strong>{i.name}</strong><p>{i.restaurant}</p>
        <small>{i.quantity} × {money(i.price)}</small></div>
      <b>{money(i.price*i.quantity)}</b>
    </div>)}
    <div className="spread total"><strong>Total</strong><strong>{money(order.total)}</strong></div>
    <div className="orderActions">
      <small>Simulated delivery.{order.can_cancel && ' You can cancel until preparation starts.'}</small>
      {order.can_cancel && <button disabled={busy} className="chip" onClick={cancel}>
        {busy?'Cancelling…':'Cancel order'}</button>}
    </div>
  </>
}

function History({id}) {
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
  return <section className="history" aria-label={id?'Order details':'Order history'}>
    {error && <p role="alert">{error} <button className="link" onClick={()=>retry(attempt+1)}>Retry</button></p>}
    {!data && !error && <p role="status">Loading orders…</p>}
    {data && !id && (data.length
      ? data.map(order=><HistoryCard key={order.id} order={order}/>)
      : <div className="empty"><ReceiptText aria-hidden="true"/><h2>No orders yet</h2>
          <p>Your orders will appear here once you place one.</p>
          <a className="primary" href="/">Find dishes <ArrowRight/></a>
        </div>)}
    {data && id && <OrderDetails order={data} busy={busy} cancel={cancel}/>}
  </section>
}

export function Orders({page,cartProps,count,placed,deliverySaved}) {
  const isCart=page==='cart'
  const id=page.split('/')[1]
  const {cart,busy}=cartProps.shop
  return <div className="orderPanel">
    <div className="orderBar">
      <h1>{isCart?'Food cart':id?'Order details':'My orders'}</h1>
      <div className="orderTabs" role="navigation" aria-label="Orders">
        <a href="/orders" aria-current={!isCart?(id?'location':'page'):undefined}>
          <ReceiptText aria-hidden="true"/>Order history
        </a>
        <a href="/cart" aria-current={isCart?'page':undefined}>
          <ShoppingBag aria-hidden="true"/>Food cart{count>0 && <b>{count}</b>}
        </a>
      </div>
    </div>
    {isCart ? <>
      <Cart {...cartProps} standalone/>
      <Checkout deliverySaved={deliverySaved} cart={cart} placed={placed} busy={busy}/>
    </> : <History key={page} id={id}/>}
  </div>
}
