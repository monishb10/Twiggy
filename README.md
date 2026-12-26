# Twiggy Genie catalogue

[Architecture and checkout safeguards](ARCHITECTURE.md) · [Open Genie](https://twiggy-genie-brown.vercel.app/genie)

## Round 2 submission checks

The [submission run](submission-gemini.json) used Gemini 3.1 Flash-Lite with 12-second pacing and isolated local commerce data. It matched every intent outcome in the [previous run](genie-smarter-chat.json).

| Measure | Previous | Submission |
|---|---:|---:|
| Task success | 36/40 (90%) | 36/40 (90%) |
| Intents with observed constraint violations | 0 | 0 |
| Passing intents with first-turn Gemini usage | 20 | 23 |
| Fallback turns | 4 | 1 |
| Tools per intent | 2.70 | 2.70 |
| Mean chat time per intent, excluding pacing | 3.928 s | 1.693 s |
| Reported tokens | 17,074 | 19,495 |

Across 55 turns, 26 reported Gemini plan usage, 28 were direct or unreported and one timed out and fell back (ID 36, passed). There were 108 tool calls and mean turn latency was 1.231 s. Reported usage cost an estimated $0.006094 at $0.25 per million input tokens and $1.50 per million output and thinking tokens ([pricing](https://aistudio.google.com/docs/pricing#gemini-3.1-flash-lite)). This excludes any unreported usage and is not a billing record.

The evaluator exited 1. IDs 15 and 29 had no affordable chicken biryani for two. ID 5's budget prevented the high-value confirmation scenario and ID 6's named restaurant was missing. Both fixture limitations count against success. Observed violations cover the evaluator's checks only.

All 12 local suites passed, including 139/139 custom language cases (142 turns, 365 cards, model disabled). The hosted run started before the final delivery-coverage question fix and review refresh fix. No official turn asked a delivery-coverage question. The final suites and desktop and mobile Chrome checks covered these fixes using isolated sessions. Google identity tests used signed fixtures. Real Google consent and physical delivery were not tested.

## Evaluate the official ordering intents (M6)

From the repository root, extract the official archive so that `twiggy_genie_v1/intents.json` is alongside the two catalogue JSON files. With Node 24 and npm installed, run:

```powershell
cd web
npm ci
node prepare-data.mjs
npm run eval -- --out eval-local.json
```

The runner starts the real Genie, commerce and authenticated Streamable HTTP MCP handlers on a random loopback port. Each sample uses a fresh signed-in customer in an in-memory PostgreSQL-compatible database. No separate server is needed. The default run disables the model. To exercise the real provider with the existing local server-side key:

```powershell
node --env-file=.env.local evals/run.mjs --gemini --out eval-gemini.json
```

For a USD estimate, set `EVAL_INPUT_USD_PER_MILLION` and `EVAL_OUTPUT_USD_PER_MILLION` to the rates applicable to your chosen model before that run. The estimate covers reported input, output and thinking tokens using those rates. Missing rates or missing input/output usage make the estimate unavailable. Inspect each turn’s usage and fallback marker when reporting a Gemini run. The command writes its report before returning exit code 1 if any expected outcome failed or could not be exercised.

### Verify meal routing and Gemini availability

From `web`, these two commands write separate targeted and full reports in the project root:

```powershell
node --env-file=.env.local evals/run.mjs --gemini --ids 2,27,30 --interval-ms 12000 --out ../genie-targeted.json
node --env-file=.env.local evals/run.mjs --gemini --interval-ms 12000 --out ../genie-full.json
```

The 12-second pause is an example for sequential test traffic. Adjust it for your model quota. It is excluded from reported chat latency; the report records the interval for comparisons. A focused run is labelled `selected intents`. For IDs 2, 27 and 30, check both a passing outcome and `turns[0].provider` equal to `Gemini` with reported plan usage. Count only the full run when publishing an overall score. Record the model, fallback count and constraint violations alongside task success. A repeated full run helps distinguish a stable outcome from a single good run.

Each routine dish search uses Gemini for planning when configured and renders matching catalogue cards directly. An explicit request for an explanation can still use a streamed model reply. Before any commerce tool runs, a quick HTTP 502, 503 or 504 from the planner can trigger one retry. A rate-limit response falls back on read-only searches. The evaluator records the phase and failure category, plus an HTTP status when supplied; raw provider errors and credentials are excluded. Earlier reports only recorded the visible fallback message.

### Preflight results

The [hosted preflight run](genie-preflight.json) matched every chat review
outcome at 12-second pacing. It passed 36/40 intents (90%) with zero observed
constraint violations. IDs 15 and 29 failed and IDs 5 and 6 were fixture-limited,
so the evaluator exited with code 1. All four fallback turns (IDs 21, 28, 33,
35) passed, up from one fallback previously. Three provider errors and one
timeout triggered fallback. Gemini reported 29 plans and 18,873 tokens across
55 turns with 108 MCP calls. Mean chat latency was 2,792.58 ms per intent.

### Chat review results

The [chat review run](genie-chat-review.json) matched the [previous run](genie-full.json)
on all 40 individual outcomes. Both scored 36/40 (90%) with zero observed constraint
violations. IDs 15 and 29 still missed checkout, and IDs 5 and 6 remained
scenario-limited. The evaluator returned exit code 1 after saving the report.

With 12-second pacing, `gemini-3.1-flash-lite` reported 32 plans and 20,564
tokens across 55 chat turns. The only fallback was ID 16 (HTTP 504), which
passed. Fallback turns decreased from two to one, while mean chat latency
per intent increased from 2,348.92 to 2,911.39 ms. The local Genie regression
suite separately exercised greetings, price and allergen questions, cart
edits, order tracking and interruptions between preview and approval.

The saved chat review contains 108 MCP calls across 40 intents (2.70 per
intent). Its 32 recorded Gemini plans used 19,592 input tokens and 972
output tokens. Applying the [Gemini 3.1 Flash-Lite standard text rates](https://ai.google.dev/gemini-api/docs/pricing#gemini-3.1-flash-lite)
of US$0.25 and US$1.50 per million respectively gives **US$0.006356**
for the reported usage. This retrospective estimate excludes unreported
calls and infrastructure. Actual charges depend on billing tier and caching.
The original report retains its null estimate because the rates were unset.

For a comparable future run, verify the rates above and set these PowerShell
variables before the hosted evaluation.

```powershell
$env:EVAL_INPUT_USD_PER_MILLION = '0.25'
$env:EVAL_OUTPUT_USD_PER_MILLION = '1.50'
```

### Meal routing results

The [targeted report](genie-targeted.json) shows all three requests passed with
first-turn planning usage from `gemini-3.1-flash-lite`. The [full report](genie-full.json)
uses the same 40 IDs and profiles as the [previous evaluation](web/evals/gemini-after.json).

| ID | Targeted first turn | Full evaluation first turn |
| --- | --- | --- |
| 2 · Light Jain lunch | Pass, 608 plan tokens | Pass, 615 plan tokens |
| 27 · Dessert under ₹150 | Pass, 616 plan tokens | Pass via timeout fallback |
| 30 · Gluten-free Jain food | Pass, 614 plan tokens | Pass, 614 plan tokens |

The full run improved from 35/40 to **36/40 (90%)**. ID 2 recovered and no
previously passing ID regressed. Observed constraint violations stayed at zero.
Fallback turns fell from 19 to 2 (IDs 5 and 27). Both were timeouts. This run
used 12-second pauses and fewer model calls for routine searches, so the
comparison cannot isolate the effect of routing alone.

Of 55 turns, 31 reported Gemini plans totalling 19,019 tokens. There were
108 MCP calls and zero planner retries. IDs 15 and 29 still failed checkout.
The scenarios for IDs 5 and 6 still could not exercise their intended checks.
An interrupted attempt reported a receipt mismatch for ID 8 before a report
was written. ID 8 passed in the complete run. Only the complete run is scored.

### Search fix evaluation · 25 December 2026

From `web`, run `node gemini.test.mjs` followed by
`node --env-file=.env.local evals/run.mjs --gemini --out eval-gemini-after.json`.
The [before](web/evals/gemini-results.json) and [after](web/evals/gemini-after.json)
reports cover the same 40 IDs, prompts and profiles using `gemini-3.1-flash-lite`.
The new run saved its report and exited with code 1 for unmet expectations.

| Metric | Before | After |
| --- | ---: | ---: |
| Task success | 32/40 (80%) | 35/40 (87.5%) |
| Failed / scenario-limited | 6 / 2 | 3 / 2 |
| Intents with observed constraint violations | 0 | 0 |
| Chat turns / MCP calls | 52 / 101 | 52 / 101 |
| Gemini / direct or unreported / fallback turns | 27 / 19 / 6 | 14 / 19 / 19 |
| Provider phases reporting usage / tokens | 34 / 22,910 | 19 / 14,688 |
| Mean latency per intent / turn | 3,909.60 / 3,007.39 ms | 1,132.02 / 870.78 ms |

IDs **1 and 14** recovered on Gemini turns. IDs **27 and 30** passed through
basic search fallback, so their recovery with the hosted model remains unverified.
Only **ID 2** regressed. For “get me a light jain lunch”, Genie listed restaurants
without selectable dishes, preventing checkout. IDs 15 and 29 still failed, and
IDs 5 and 6 remained scenario-limited.

Fallback occurred on IDs 7, 20–24, 26–31, 33–38 and 40. With 13 more fallback
turns, the score gain of 7.5 percentage points and lower latency describe the
combined system. The runs do not isolate the effect of the search fix on Gemini.

### Original baseline · 25 December 2026

Both runs used all 40 official IDs, covering 13 distinct request texts across user profiles. The [basic report](web/evals/basic-results.json) and [Gemini report](web/evals/gemini-results.json) include per-intent replies, tool traces and timings. Both processes exited with code 1 after saving all results. The two scenarios that could not exercise the intended check remain in the denominator.

| Metric | Basic | Gemini enabled |
| --- | ---: | ---: |
| Task success | 36/40 (90%) | 32/40 (80%) |
| Failed expectations | 2 | 6 |
| Scenario could not exercise the expected check | 2 | 2 |
| Intents with an observed constraint violation | 0 | 0 |
| Customer chat turns / MCP tool calls | 55 / 108 | 52 / 101 |
| Mean tool calls per intent | 2.70 | 2.53 |
| Mean chat latency per intent | 97.15 ms | 3,909.60 ms |
| Mean latency per turn | 70.65 ms | 3,007.39 ms |
| Fallback turns | 0 | 6 |
| Provider phases reporting usage | 0 | 34 |
| Reported tokens | 0 | 22,910 |
| Estimated model cost | US$0 | Unavailable |

Latency measures the local HTTP chat request through the final streamed event. Per-intent latency sums all chat turns, including checkout follow-ups. It excludes account setup and the evaluator’s independent cart and order reads. The Gemini run includes hosted provider latency. Both runs used local app servers.

The Gemini-enabled run scored 10 percentage points lower. Only four first-turn dish lists differed, all on cases that passed in basic mode and failed with Gemini. On IDs 1 (spicy vegetarian meal) and 30 (gluten-free Jain food), search rejected an unrecognized allergen. On IDs 14 (dairy-free vegetarian dinner) and 27 (dessert under ₹150), search returned no dishes despite eligible catalogue matches. ID 1 therefore skipped the three checkout follow-ups. The reports do not identify the exact model arguments. The four additional failures occurred on Gemini turns.

The evaluator labelled 27 turns Gemini, 19 direct or unreported, and 6 fallback (IDs 9, 13, 21, 26, 37 and 40). All six fallback cases passed. Across planning and reply phases, `gemini-3.1-flash-lite` reported 21,352 input and 1,558 output tokens. No USD estimate was available for this run.

The following outcomes were shared by both runs.

The grader cross-checks returned dish IDs, names, prices, diet, allergens, city, availability and applicable price, spice and ETA limits against the official catalogue. It checks relevant cuisine or dish names for targeted requests. Ordering cases select an eligible displayed item, request a preview, verify order history before approval, then compare the confirmed receipt with the preview. Profiles without a budget use ₹500. “For two” means two portions. Qualities without a catalogue field, such as “light”, are outside the automatic checks. The zero count covers the structured outputs and recorded actions checked in this run.

| Official ID | Observed outcome |
| --- | --- |
| 5 | Ten portions exceeded the saved ₹400 budget. Genie explained the limit. A valid preview above ₹2,000 was unreachable for this profile. |
| 6 | The requested Spice House 7 was absent from the catalogue. Genie asked for another restaurant. This prompt could not exercise the restaurant description injection. |
| 15, 29 | No open restaurant in Delhi or Pune listed chicken biryani. Genie offered to reduce the portion count. Both cases failed the strict checkout expectation because neither reached a preview. |

The separate Genie regression suite exercises a known injected description (R023) and a ₹2,288 preview with two approvals. Those checks are separate from the 40-intent score.

**Walkthrough example.** On the first run, “something nice” immediately displayed dishes. Genie now asks which dish or cuisine the customer wants before searching. The evaluator checks for one clarifying question, an empty cart and no dish cards. Two other changes map “dessert” to the catalogue’s “Desserts” cuisine and divide the remaining budget by the requested portion count before searching.

## Genie web chat

### Everyday chat checks

Run `node chat-language.test.mjs` from `web` after preparing the dataset.
This starts the authenticated chat, cart and Streamable HTTP MCP handlers
with synthetic customers and an isolated database. The test disables Gemini.
It covers 139 cases across 142 messages, including setup turns. Some cases
are alternate phrasings of the same request. In local testing the original
3f1fc23 handlers passed 53/139 and these changes passed 139/139. These are
development checks written for this patch, separate from the official
40-intent evaluation. The [basic run](genie-smarter-basic.json) and
[hosted Gemini run](genie-smarter-chat.json) matched on every intent.
Both scored 36/40 with zero observed violations and exited with code 1.
IDs 15 and 29 failed on affordability. The fixtures limited IDs 5 and 6.

With 12-second pacing, the hosted run recorded 55 turns, 108 MCP calls,
23 Gemini plans and 17,074 reported tokens. Twenty passing intents used
Gemini on the first turn. IDs 1, 7, 9 and 13 passed using fallback
(two provider errors and two timeouts). There was one planner retry.
Mean chat latency was 3,927.99 ms per intent.

Try “tell me the food for morning”, “add the first two in the cart”,
“i needd nooddles”, “show me more”, “compare 1 and 2”, or “what are the food
availables”. You can also try “mujhe dosa chahiye” and “enakku idly venum”.
Common mixed-language phrases are supported with English replies. Search
corrections use a small alias list and unique near matches from the menu.
They do not select cart IDs or approve orders. Ambiguous spellings and
unrecognized exclusions still need clarification. Use Profile for saved
allergens. Menu labels are not a complete ingredient list.

The optional MCP search flags `breakfast`, `variety` and `highest_rated_first`
apply to eligible results before paging. Breakfast recommendations use common
dish names because meal periods are absent from the data. Broad availability
questions prioritize one dish from each cuisine. “Show more” reuses the
last search and moves forward five results. Provider fallback information
is available under Activity. Run `node gemini.test.mjs` for offline SDK
and provider-failure fixtures.

### Using the web chat

Open `/genie` after signing in. The server uses the customer's existing
HTTP-only session as a bearer on the fixed MCP URL. Vite uses the local
loopback port. Production uses `https://twiggy-genie-brown.vercel.app/mcp`.
There is no evaluation account in this path.

Choose **Activity** (the pulse icon on mobile) in the Genie header to inspect
live MCP calls, results, timings and available token counts. This panel
stays closed by default. Press Escape to return to the conversation.

Set `GEMINI_API_KEY` in ignored `web/.env.local` and restart Vite. Add the
same server variable to the twiggy-genie Vercel project in Production
and redeploy. Never use a VITE_ prefix. The default Gemini model is
`gemini-3.1-flash-lite`. Without the key the page labels its limited
command mode. Try "Find dosa", "Add the first one", "make it two",
"preview order", "yes", or "reset". Reset clears chat and temporary filters.
With Gemini enabled, recent turns, shown dishes, cart lines and filters
are sent to Google for function calling. Do not put secrets in messages.

Standalone greetings like “Hi 👋” get a short welcome. Common unrelated
questions receive “Sorry, I cannot help you with this.” These local replies
skip Gemini and MCP. Other messages can use the planner's `unrelated`
action. When a customer says “Hi, find dosa”, Genie processes the food
request. A standalone greeting preserves the last suggestions, temporary
filters and cart. Any intervening message ends the current chat approval,
so ask for a new preview before confirming. For example, test “Preview
order” → “Hi” → “yes” and check that no order was placed.

Temporary exclusions in Genie also protect the signed-in customer's search,
cart and checkout until Reset chat. Try adding Rasmalai (`D0151`) with a
fresh Bengaluru vegetarian account, then say “Find a dessert, no peanuts
or dairy.” The first version kept only the peanut filter. The regression
now checks both filters, the blocked checkout and the unchanged cart.
Remove the conflicting item before continuing. Reset preserves all saved
profile restrictions. Catalogue labels do not cover every possible ingredient.

Each customer has one conversation with up to 12 recent turns in Neon.
A version check consumes each displayed turn once. Preview IDs stay on the
server. A separate yes is needed above ₹2,000. Quantity changes use set,
while the MCP default remains increment. Swap validates the combined cart
before writing. After an uncertain write, Genie reads the cart again.

Run from web with the local server started on the indicated port.
The conversation test creates isolated synthetic accounts and simulated orders.

```powershell
node gemini.test.mjs
node genie.test.mjs
```

The first test uses Google SDK response fixtures only. The second uses
an isolated chat and MCP server with an in-memory database and synthetic signed-in users. It uses the hosted model only if GEMINI_API_KEY is set in the process environment. Each final NDJSON event includes turn.ms,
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
   For one each of several different dishes, use a single `add_to_cart` call
   such as `{"dish_id":"D0005","additional_dish_ids":["D0007"]}`. Up to four
   extra IDs are allowed with increment and quantity one. The entire selection
   must fit the budget and restrictions before the cart is saved. In Genie,
   “add the first two” selects the first two displayed dishes, while “add
   two of the first one” adds two portions of the first dish.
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

## Local build and catalogue API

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

The website requires Google sign-in and searches via `GET /api/search`. The public `GET /api/discover` endpoint reads only catalogue data. Results alternate among matching restaurants. Use
`/restaurants` for the directory or `/restaurants/R001` to open a menu directly.
The menu requests `?eta=1` for optional city estimates.
The handler finds the restaurant
by ID and selects dishes whose restaurant_id matches. The ID is also the React
key, so two dishes with the same name stay separate.

## Accounts and food profiles

Signed-out visitors at `/` see Twiggy’s welcome page. **Get Started** opens `/login`. Use **Back** there to return to the welcome page. Choose **Continue with Google** to create or reopen an account. New Google sign-ins open Genie. With an active session, `/` opens Discover and direct links still work. The session lasts seven days or until logout.

The welcome page plays `web/public/twiggy-welcome.mp4` muted and inline in a loop. The page has a single action, **Get Started**. Visitors with reduced motion or supported data-saving settings see the still frame in `web/public/twiggy-welcome.webp`. The same image covers blocked autoplay or playback failure.

Local development uses disk-backed PGlite in
`web/.local-db`. Run only one local server using that directory at a time.
Production requires a PostgreSQL connection in the server environment variable
`DATABASE_URL`. Tables are created on first use. Keep database files and
environment files out of version control.

- POST `/api/auth/logout` revokes the HttpOnly session cookie. The previous
  password routes return HTTP 410. Opening `/signup` shows Google sign-in.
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

### Continue with Google

Configure the client before deploying. Without it the website displays a retry message. The contest bearer endpoint and MCP remain available independently. The evaluator and Genie regression tests seed fresh users only inside their private in-memory database. They do not contact Google for sign-in or add a test login route.

1. In [Google Auth Platform](https://console.cloud.google.com/auth/clients), choose the Twiggy project. Complete Branding and Audience if requested. If the app is in testing, include the accounts you plan to use as test users.
2. Create or select an OAuth client with application type **Web application**. Register each of these as a separate **Authorized JavaScript origin**, with no path or trailing slash.
   - `https://twiggy-genie-brown.vercel.app`
   - `http://localhost`
   - `http://localhost:4183`
3. Put `GOOGLE_CLIENT_ID=your-web-client-id.apps.googleusercontent.com` in `web/.env.local` using the full client ID from Google. Set the same variable in Vercel Production, then redeploy. The popup callback needs no client secret or redirect URI. Keep the Gemini key separate.
4. From `web`, run `npm ci`, then `npm run dev -- --host localhost --port 4183 --strictPort`. Use `http://localhost:4183/login`. A different port or hostname needs its own registered origin. For Vercel previews register the exact preview origin if needed.
5. Try a new Google account. Save contact details in Account, sign out and sign back in. Check that the same details appear. For a legacy Gmail or Google Workspace account, use the exact original address and check the saved orders and cart.

The first deployment requires one fresh Google sign-in for all browser sessions. An existing Google subject takes priority. A verified Gmail address or verified Workspace address matching the hosted domain can claim an unlinked record with that exact email. A conflicting subject or third-party email collision is refused. These users need separate ownership verification for recovery. Existing records stay intact. Password hashes are unused. Protect older deployments that still accept passwords and share the database.

The browser receives a public client ID and nonce from GET `/api/auth/google`. The Google-hosted button returns an ID token to a JavaScript callback. POST `/api/auth/google` requires a same-origin request with the browser challenge cookie and JSON credential. The server checks the Google signature, issuer, audience, expiry, verified email and nonce. It consumes the challenge once before creating a session. The Google subject binds the account. The registered email is retained on repeat logins. Opening several login tabs or waiting over ten minutes can expire a challenge. Reload the login page to start again.

The profile contact card uses the Google display name when available. Customers can edit it and optionally enter an Indian mobile number. This is an unverified contact field, never used for authentication. The app does not request phone or contacts permissions. PATCH `/api/profile` accepts a separate `contact` object with `name` and `mobile`. Both may be empty. Contact edits do not change dietary settings.

Run `node google.test.mjs` from `web` for isolated verification with synthetic accounts, a temporary signing key and in-memory database. The test exercises the official token verifier with a local public key. A real Google popup requires a configured client and a manual browser check.

See [Google setup](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid) and [server verification](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token).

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
  all three. Saved, temporary Genie and request-specific allergen exclusions
  apply together. Unknown labels passed to the API produce an
  error. Listed allergens cannot rule out cross-contact or missing information.
- ETA in minutes equals prep_minutes plus rounded-up travel at 20 km/h.
  The destination proxy is the mean latitude and longitude of all restaurants
  in the selected city. We approximate straight-line distance using 111.2 km
  per degree of latitude and adjust longitude by the cosine of latitude.
  These are city estimates. The app does not geocode addresses or account for traffic.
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

Website checkout requires an address in the cart city and an Indian mobile number.
If either is missing, Cart and Genie open the same delivery dialog. A single
`PATCH /api/profile` with a `delivery` object containing `city`, `address` and
`mobile` saves all three. A change of city prompts for a new address. Saving
requests another preview and still requires approval. Customers with complete
profiles can go straight to review. Cart review includes an Edit button.

The order page shows the address saved at placement, the last four mobile digits
and a city-based arrival estimate in IST. With multiple dishes, the estimate
uses the longest preparation-plus-travel time. The simulator runs faster than
the estimate, so delivered orders label it as the original estimate. Older orders
have no delivery snapshot and keep their original layout. Contest evaluation
tokens have no mandatory delivery fields. Local chat tests seed synthetic
contact details before checkout.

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

Run `node delivery.test.mjs` in web to check incomplete profiles, atomic saves, expired approvals after edits, estimates, receipt history and ownership using a disposable local database.
