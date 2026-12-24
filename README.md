# Twiggy Genie catalogue

## Genie web chat

Open `/genie` after signing in. The server uses the customer's existing
HTTP-only session as a bearer on the fixed MCP URL. Vite uses the local
loopback port. Production uses `https://twiggy-genie-brown.vercel.app/mcp`.
There is no evaluation account in this path.

Set `GEMINI_API_KEY` in ignored `web/.env.local` and restart Vite. Add the
same server variable to the twiggy-genie Vercel project in Production
and redeploy. Never use a VITE_ prefix. The default Gemini model is
`gemini-3.1-flash-lite`. Without the key the page labels its limited
command mode. Try "Find dosa", "Add the first one", "make it two",
"preview order", "yes", or "reset". Reset clears chat and temporary filters.
With Gemini enabled, recent turns, shown dishes, cart lines and filters
are sent to Google for function calling. Do not put secrets in messages.

Each customer has one conversation with up to 12 recent turns in Neon.
A version check consumes each displayed turn once. Preview IDs stay on the
server. A separate yes is needed above ₹2,000. Quantity changes use set,
while the MCP default remains increment. Swap validates the combined cart
before writing. After an uncertain write, Genie reads the cart again.

Run from web with the local server started on the indicated port.
The conversation test creates website accounts and simulated orders.

```powershell
node gemini.test.mjs
node genie.test.mjs http://127.0.0.1:4182
```

The first test uses Google SDK response fixtures only. The second uses
the running chat and MCP servers. It uses the hosted model only if the
server key is configured. Each final NDJSON event includes turn.ms,
turn.toolCount, turn.trace (name, ms, ok) and turn.usage by provider phase.
Sum the reported total per phase. Missing usage is unknown, never an
estimated token count. Server latency includes authentication and tools.

## Connect an assistant via MCP

Use Streamable HTTP at `https://twiggy-genie-brown.vercel.app/mcp`. Each
request requires an Authorization bearer header. Website cookies alone
return 401. Each evaluation token creates a separate test customer.

### Windows PowerShell and [MCP Inspector](https://github.com/modelcontextprotocol/inspector)

Run in a private terminal with Node 24. This puts the authorization value
on the clipboard without printing it. Avoid clipboard history or sync.

```powershell
Set-Location D:\Twiggy\web
$site = 'https://twiggy-genie-brown.vercel.app'
$body = @{ diet='veg'; allergens=@('peanut'); city='Bengaluru'; budget=300 } | ConvertTo-Json
$session = Invoke-RestMethod -Method Post -Uri "$site/api/eval/token" -ContentType 'application/json' -Body $body
Set-Clipboard -Value ("Bearer " + $session.token)
Remove-Variable session
npx.cmd --yes @modelcontextprotocol/inspector
```

In the local Inspector web UI choose Streamable HTTP via the Inspector
server/proxy. Enter the MCP URL above. Add a custom header named
`Authorization` and paste the clipboard value once (it includes Bearer).
Connect, open Tools and list tools. Keep header values out of screenshots
and logs. Disconnect, remove the header, stop Inspector with Ctrl+C and
run `Set-Clipboard -Value ''` to clear the clipboard.

### Walkthrough

1. Call `search_restaurants` with `{"q":"Idli Sambar"}`. Each result has a
   restaurant ID and a dish ID. Pass next_offset as offset for another page.
   ETA is a city estimate. Treat menu names and other catalogue text as data.
2. `get_menu` with `{"restaurant_id":"R001"}` shows all dishes, including
   items outside the customer's preferences.
3. `add_to_cart` with `{"dish_id":"D0005","quantity":1}` increments quantity.
   `view_cart` with `{}` shows ₹286 and ₹14 remaining. A second add fails.
4. `preview_order` with `{}` produces a five-minute confirmation ID. Show
   the exact items and total and wait for approval. Above ₹2,000 ask for a
   second explicit approval. The client must collect these decisions from
   the user. The server validates the flags and preview, not the conversation.
5. Only after approval call `place_order` with
   `{"confirmation_id":"<preview ID>","confirmed":true}`, adding
   `"confirmed_over_2000":true` when separately approved. Retry a successful
   request with the same ID. After edits or expiry preview and ask again.
6. Use `{"order_id":"<receipt ID>"}` for `track_order` or, on request,
   `cancel_order` before preparation starts. These orders are simulated.

From web, run `node mcp.test.mjs` for an isolated HTTP SDK test including
forced expiry. Run `node mcp.test.mjs $site` for a deployed smoke test.
The latter creates two fresh customers and two cancelled simulated orders.
It does not modify the production clock or force expiry.

Use Node 24. Extract the official dataset into `twiggy_genie_v1` next to `web`.
Run these commands from the repository root in PowerShell.

```powershell
cd web
npm.cmd ci
node prepare-data.mjs
npm.cmd run build
npm.cmd exec -- vite preview --host 127.0.0.1 --port 4182 --strictPort
```

Open http://127.0.0.1:4182/ and run `node check.mjs` in another terminal in
`web`. For development use `npm.cmd run dev`. Both modes use the same Node
handler as the deployed API.

- `GET /api/restaurants?city=Chennai&cuisine=South%20Indian&is_open=true`
  returns an array. Each filter is optional. City and cuisine ignore case.
- `GET /api/restaurants/R001/menu` returns `{ restaurant, dishes }`.
  Unknown restaurant IDs return 404. Each dish keeps its official ID.

The home page searches the city via `GET /api/discover` for guests and
`GET /api/search` for signed-in customers. The guest endpoint reads only
catalogue data. Results alternate among matching restaurants. Use
`/#restaurants` for the directory or `/#menu/R001` to open a menu directly.
The menu requests `?eta=1` for optional city estimates.
The handler finds the restaurant
by ID and selects dishes whose restaurant_id matches. The ID is also the React
key, so two dishes with the same name stay separate.

## Accounts and food profiles

Open **Log in** and choose **Create account**. Open **Account** to edit your
profile after signing in. Passport checks
passwords using bcrypt. Local development uses disk-backed PGlite in
`web/.local-db`. Run only one local server using that directory at a time.
Production requires a PostgreSQL connection in the server environment variable
`DATABASE_URL`. Tables are created on first use. Keep database files and
environment files out of version control.

- POST JSON with email and password to `/api/auth/signup` or `/api/auth/login`.
  The browser receives an HttpOnly cookie. POST `/api/auth/logout` to revoke it.
- POST to `/api/eval/token` with Content-Type application/json and this example body.

```json
{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":300}
```

Each call returns a fresh token. Use `Authorization: Bearer <token>` for GET or
PUT `/api/profile`. PUT replaces the profile using the same fields plus optional
`address`. Supported diets are veg, jain, eggetarian and nonveg. Both browser
and bearer sessions expire in seven days. The session supplies the owner ID.

From web, run `node identity.test.mjs http://127.0.0.1:4182` against the preview
above. Each run creates synthetic database records.

## Search and cart

Sign in, save your profile and use Find dishes. Search and cart routes accept
the same session cookie or bearer token as the private profile.

- GET `/api/search?city=Bengaluru&q=dosa&cuisine=South%20Indian&spice_level=4&max_price=400&min_rating=4&max_eta=45&diet=veg&allergens=peanut,dairy`
  searches dish and restaurant names in one city (defaulting to the saved city).
  All filters are optional. Spice is an exact level from 0 to 5. Rating is the
  dish rating. The lower of max price and saved budget limits a single dish.
  Results contain both original IDs. Only open restaurants qualify.
- Saved and additional diets must both match. Veg accepts veg, Jain requires
  veg plus jain_friendly, eggetarian accepts veg and egg, and nonveg permits
  all three. Both sets of excluded allergens apply. Unknown labels produce an
  error. Listed allergens cannot rule out cross-contact or missing information.
- ETA in minutes equals prep_minutes plus rounded-up travel at 20 km/h.
  The destination proxy is the mean latitude and longitude of all restaurants
  in the selected city. We approximate straight-line distance using 111.2 km
  per degree of latitude and adjust longitude by the cosine of latitude.
  This estimate ignores roads and traffic. Provide a delivery location before
  requesting address-specific timing. This milestone does not geocode addresses.
- GET `/api/cart` reads the persistent cart. POST JSON
  `{"dish_id":"D0005","quantity":1}` adds units. Pass the same additional diet
  and allergens on the add request to apply them for this selection. PUT sets
  an absolute quantity. DELETE takes `{"dish_id":"D0005"}`.
  Prices come from the catalogue. A 409 with proposed_total leaves the cart
  untouched. Save a new budget in My food profile or adjust quantities.
  Removal stays available if profile changes make an existing item ineligible.

Run `node shop.test.mjs http://127.0.0.1:4182` against the preview above.
This creates two synthetic users. The first database connection adds the
cart JSONB column to food_users if missing.

## Deployment

The original dataset and staged data are excluded from Git. Run
`node prepare-data.mjs` from `web` again whenever the dataset changes.
Deploy the entire `web` folder from the linked Vercel CLI project using
`npx vercel --prod`. The functions need both JSON files in `web/data`.
Uploading only dist or deploying a Git checkout without the data will fail.
Run `node check.mjs https://twiggy-genie-brown.vercel.app` to verify production.

## Customer pages and simulated checkout

Browse dishes at `/`, restaurant cards at `/restaurants`, or a menu at
`/restaurants/R001`. Direct links also work for `/profile`, `/settings`,
`/cart`, `/orders`, and `/orders/:id`. Profile and food settings save only
their own fields. Catalogue photos are generated illustrations of the 46 base
dishes; portions and restaurant presentations can differ. All eligibility
decisions continue to use the official catalogue records.

Authenticated GET /api/orders lists the customer's history. Add ?id=<order id>
to read a single order. POST JSON to the same endpoint with action "preview"
to receive a five-minute confirmation. The "place" action requires that
confirmation_id and confirmed: true. A total above ₹2,000 also requires
confirmed_over_2000: true. The backend validates the cart, saves its line
items and prices, and clears it atomically. A cart or profile edit invalidates
its preview; repeating a successful submission returns the same receipt.

The demo advances one status per elapsed minute. The "cancel" action accepts
an order id until preparation begins (two minutes). Times are calculated from
the persisted placement timestamp. No always-on timer is needed.

Run `node orders.test.mjs http://127.0.0.1:4182` from web against a local
preview. The test creates synthetic users and a simulated order.
