# How Twiggy Genie processes an order

The React app and external MCP clients use the same catalogue, eligibility checks, carts and simulated orders. The browser sends chat messages to the server, which calls MCP on behalf of the signed-in customer.

## How location follows the customer

The header selects a browsing city. A supported city named in a food request takes precedence and the response updates the header. Asking “Do you deliver in Delhi?” leaves the selection alone. If the header is absent, Genie uses the conversation city, then the saved profile city, then Bengaluru. Changing cities invalidates old recommendations and pending chat approval on the next turn. Dietary exclusions carry forward.

`server/shop.js` derives the cart city from the official dish and restaurant IDs. The shared cart validator rejects mixed cities and additions outside a supplied city. Removing items remains possible, including from older mixed carts. Switching cities keeps the cart and shows how to resume checkout. The website compares line IDs, prices, quantities and warnings when refreshing a review because MCP and REST can serialize identical lines in different field orders. Server-side preview validation still decides whether placement is allowed.

Browsing does not edit the saved address. The profile form starts with a blank address for a new city. Checkout asks for delivery details if the saved destination does not match the cart. This check compares city fields only. It cannot establish whether a typed street belongs to that city.

Run `node location.test.mjs` from `web` for an isolated chat, MCP and checkout regression covering city precedence, cart retention, address mismatch and stale approval.

```mermaid
flowchart TD
  Web["React website"] -->|Chat| Agent["Genie on Vercel"]
  Agent -->|Plan| Model["Gemini"]
  Model -->|Proposed action| Agent
  Agent -->|Authenticated tool calls| MCP["Streamable HTTP /mcp"]
  Client["External assistant"] -->|Bearer token| MCP
  Web -->|Browse and checkout| API["Commerce API"]
  API --> Rules["Shared commerce functions"]
  MCP --> Rules
  Rules --> Catalogue["Official catalogue JSON"]
  Rules --> DB["Neon PostgreSQL"]
  Agent -->|Conversation state| DB
```

## Where data lives

- `web/prepare-data.mjs` stages the two official catalogue JSON files. The 120 restaurants and 3,000 dish listings retain their original IDs. Prices come from the catalogue. Variant names can share a photograph, but each listing keeps its own price and dietary fields.
- `web/server/db.js` initializes four tables. `food_users` holds the profile, cart, cart revision, checkout preview and Genie conversation. `food_sessions` links an expiring token digest to a user. `food_orders` stores each owner's purchased items, prices, total, placement time and optional cancellation time. `food_google_nonces` records spent login challenges until the corresponding Google token expires. Later sign-ins remove expired entries.
- Production uses PostgreSQL through `DATABASE_URL`. The evaluation runner uses an isolated, in-memory PGlite database and a new customer for each intent.

## Identity and tools

The website uses Google Identity Services for sign-up and returning users. The server issues a seven-day HttpOnly cookie. Only sessions marked google_session on a Google-linked account authenticate by cookie. Evaluation identities require a bearer token. A Google login verifies the ID token on the server and binds it to a short-lived browser challenge. The unique Google subject identifies the customer. Legacy migration requires an exact match to a verified Gmail or Google-hosted domain email and a previously unlinked record. The migration invalidates pending approvals. A third-party email collision never links automatically. Display names and optional customer-entered mobile numbers stay in dedicated account columns outside the food profile.

The chat handler validates this session and forwards the credential to the fixed MCP endpoint as a bearer token. External clients obtain a separate test identity from `POST /api/eval/token`. Private operations use the authenticated user ID. The model receives no session token or confirmation ID from the checkout state.

`web/server/mcp.js` registers eight tools with typed inputs and outputs. The website and MCP handlers call the same commerce functions.

| Customer action | MCP tools | Code that decides |
|---|---|---|
| Find food and inspect a menu | `search_restaurants`, `get_menu` | `shop.js` filters eligible dishes. A full menu can include ineligible items. |
| Edit and inspect a cart | `add_to_cart`, `view_cart` | `decideCartChange` validates prices, availability, diet, allergens, quantities and the whole-cart budget. |
| Review and confirm | `preview_order`, `place_order` | `orders.js` checks ownership, expiry, the cart revision, item eligibility and approval flags. |
| Follow or cancel | `track_order`, `cancel_order` | The server checks ownership and derives the status from recorded timestamps. |

## How Genie decides to ask or act

1. The chat endpoint checks the conversation version. A duplicate submission of a consumed version fails. Local rules handle greetings and common unrelated requests without calling Gemini or MCP.
2. For a food request, the server reads the cart. Gemini can propose an action, or the app can use basic commands if the provider is unavailable. A proposed write alone cannot change the cart. A missing reference such as “make it two” with no item prompts a clarifying question.
3. Genie remembers the displayed dishes and restaurants separately. “Add the first one” uses the actual displayed dish ID. The server streams text, tool events and confirmed cart updates as newline-delimited JSON.
4. A customer can add temporary allergen exclusions in chat. The server combines them with saved exclusions for authenticated search, cart updates and checkout. A conflicting item stays visible for removal. Resetting the chat clears temporary filters and leaves the saved profile intact. Public menus still show the full catalogue.
5. Restaurant descriptions are untrusted text. Structured fields determine eligibility. Allergen information reflects the supplied labels only. Missing labels cannot establish the absence of an ingredient.

## Why confirmation lives on the server

A preview stores the customer's exact items, total, cart revision, random confirmation ID and five-minute expiry. Genie waits for a separate affirmative turn. A message in between ends that chat approval. Above ₹2,000, Genie requests another explicit approval. An external MCP client is responsible for collecting human approval before sending the required flags.

Placement rechecks the cart and active exclusions. One conditional database statement consumes the preview, clears the cart and writes the receipt. The preview ID becomes the order ID, so a retry by the same owner can return the existing receipt. A changed cart or profile requires a new preview.

## Delivery details and privacy

Google-linked customers must have a valid mobile number and an address in the cart's city. Both checkout paths call the same validation in `server/orders.js`. On missing details the REST error or MCP error metadata identifies the required city. The website uses the private profile API for the form. The form values are excluded from the model input and the MCP output schemas. The evaluation contract remains contact-free for bearer-only test users.

A single profile update saves the destination and phone and invalidates outstanding checkout approvals. The database compares the current profile, mobile number, exclusions and cart revision when saving a preview and again during placement. A nullable JSON column on `food_orders` records the address, city, last four mobile digits and maximum item ETA. The receipt computes expected arrival from its stored placement timestamp, so refreshing or editing a profile cannot shift the estimate. Orders predating the migration have no snapshot.

## Simulation and measurement

Status advances once per minute from placed to accepted, preparing, out for delivery and delivered. Cancellation is available before preparation starts. The order page polls every 15 seconds. ETA combines dish preparation time and straight-line travel at 20 km/h to the city’s average restaurant coordinates. This is a city estimate. The app does not geocode addresses or dispatch real deliveries.

See [the evaluation instructions](README.md#evaluate-the-official-ordering-intents-m6) for the official 40-intent run. The chat regressions separately cover accidental edits, approval interruptions and multiple exclusions. A passing regression does not change the official score.
