import { randomUUID } from 'node:crypto'
import { one } from './db.js'
import { ShopError, viewCart, readCustomer, cartJourney } from './shop.js'

const stages = ['PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED']
const minute = 60_000
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function checkedCart(user) {
  const cart = viewCart(user)
  if (!cart.items.length || cart.warning) throw new ShopError(cart.warning || 'Your cart is empty.', 409)
  return cart
}

function deliveryFor(user,items) {
  // The contest creates bearer-only users with no contact fields.
  if (!user.website) return null
  const {city,eta_minutes}=cartJourney(items)
  const address=user.profile.address?.trim()
  if (!address || city!==user.profile.city || !/^\+91[6-9]\d{9}$/.test(user.mobile||'')) {
    throw new ShopError('Save your address in '+city+' and a mobile number to review this order.',409,
      {code:'DELIVERY_REQUIRED',city})
  }
  return {city,address,mobile_last4:user.mobile.slice(-4),eta_minutes}
}

function present(row) {
  const elapsed = Math.max(0, Date.now() - new Date(row.placed_at).getTime())
  const status = row.cancelled_at ? 'CANCELLED' : stages[Math.min(4, Math.floor(elapsed / minute))]
  return { id: row.id, items: row.items, total: row.total, placed_at: row.placed_at, status,
    ...(row.delivery && {delivery:{...row.delivery,
      expected_at:new Date(new Date(row.placed_at).getTime()+row.delivery.eta_minutes*minute).toISOString()}}),
    can_cancel: ['PLACED', 'ACCEPTED'].includes(status) }
}

export async function previewOrder(owner) {
  const user = await readCustomer(owner)
  const { items, total } = checkedCart(user)
  const delivery=deliveryFor(user,items)
  const preview = { ...(delivery && {delivery}), confirmation_id: randomUUID(), expires_at: new Date(Date.now()+5*minute).toISOString(),
    revision: String(user.cart_revision), total, items, requires_extra_confirmation: total > 2000 }
  const saved = await one(`UPDATE food_users SET checkout=$1 WHERE id=$2 AND cart_revision=$3 AND profile=$4
    AND mobile IS NOT DISTINCT FROM $6
    AND COALESCE(genie #> '{filters,allergens}', '[]'::jsonb)=$5::jsonb RETURNING id`,
    [JSON.stringify(preview), owner, user.cart_revision, JSON.stringify(user.profile), JSON.stringify(user.exclusions),user.mobile])
  if (!saved) throw new ShopError('Your cart or profile changed. Review it again.', 409)
  return preview
}

export async function getOrder(owner, id) {
  if (!uuid.test(id)) throw new ShopError('Order not found.', 404)
  const row = await one('SELECT * FROM food_orders WHERE user_id=$1 AND id=$2', [owner, id])
  if (!row) throw new ShopError('Order not found.', 404)
  return present(row)
}

export async function placeOrder(owner, body) {
  const id = body.confirmation_id
  if (typeof id !== 'string' || !uuid.test(id) || body.confirmed !== true)
    throw new ShopError('Review the cart and confirm your order.', 409)
  const existing = await one('SELECT * FROM food_orders WHERE user_id=$1 AND id=$2', [owner,id])
  if (existing) return present(existing)
  const user = await readCustomer(owner)
  const preview = user.checkout
  if (preview?.confirmation_id !== id || Date.parse(preview.expires_at) <= Date.now())
    throw new ShopError('This preview is out of date. Review your cart again.', 409)
  const { items, total } = checkedCart(user)
  const delivery=deliveryFor(user,items)
  if (delivery && Object.entries(delivery).some(([key,value])=>preview.delivery?.[key]!==value))
    throw new ShopError('Delivery details changed. Review your cart again.',409)
  if (total !== preview.total || String(user.cart_revision) !== preview.revision)
    throw new ShopError('Your cart changed. Review it again.', 409)
  if (total > 2000 && body.confirmed_over_2000 !== true)
    throw new ShopError('Confirm the total above ₹2,000 before placing this order.', 409)
  // The conditional UPDATE and INSERT are one atomic statement on both database drivers.
  const placed = await one(`WITH claimed AS (
    UPDATE food_users SET checkout=NULL, cart='{}'::jsonb, cart_revision=cart_revision+1
    WHERE id=$1 AND checkout->>'confirmation_id'=$2 AND cart_revision=$3 AND profile=$4
    AND COALESCE(genie #> '{filters,allergens}', '[]'::jsonb)=$7::jsonb
    AND mobile IS NOT DISTINCT FROM $8
    AND (checkout->>'expires_at')::timestamptz > now() RETURNING id)
    INSERT INTO food_orders(id,user_id,items,total,delivery)
    SELECT $2::text::uuid,id,$5::jsonb,$6,$9::jsonb FROM claimed RETURNING *`,
    [owner,id,user.cart_revision,JSON.stringify(user.profile),JSON.stringify(items),total,
      JSON.stringify(user.exclusions),user.mobile,delivery && JSON.stringify(delivery)])
  if (placed) return present(placed)
  const retry = await one('SELECT * FROM food_orders WHERE user_id=$1 AND id=$2', [owner,id])
  if (retry) return present(retry)
  throw new ShopError('The preview changed. Review your cart again.', 409)
}

export async function listOrders(owner) {
  const result = await one(`SELECT COALESCE(json_agg(o ORDER BY placed_at DESC),'[]') AS orders
    FROM food_orders o WHERE user_id=$1`, [owner])
  return result.orders.map(present)
}

export async function cancelOrder(owner, id) {
  await getOrder(owner,id)
  const row = await one(`UPDATE food_orders SET cancelled_at=COALESCE(cancelled_at,now())
    WHERE user_id=$1 AND id=$2 AND (cancelled_at IS NOT NULL OR placed_at > now()-interval '2 minutes')
    RETURNING *`, [owner,id])
  if (!row) throw new ShopError('Preparation has started. This order can no longer be cancelled.',409)
  return present(row)
}
