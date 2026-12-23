# Twiggy Genie catalogue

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

React requests the menu when the page opens. The handler finds the restaurant
by ID and selects dishes whose restaurant_id matches. The ID is also the React
key, so two dishes with the same name stay separate.

## Deployment

The original dataset and staged data are excluded from Git. Run
`node prepare-data.mjs` from `web` again whenever the dataset changes.
Deploy the entire `web` folder from the linked Vercel CLI project using
`npx vercel --prod`. The functions need both JSON files in `web/data`.
Uploading only dist or deploying a Git checkout without the data will fail.
Run `node check.mjs https://twiggy-genie-brown.vercel.app` to verify production.
