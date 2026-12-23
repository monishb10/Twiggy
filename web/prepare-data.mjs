import { copyFileSync, mkdirSync } from 'node:fs'

// Stage only the official catalogue files for server-side use.
mkdirSync('data', { recursive: true })
for (const name of ['restaurants.json', 'dishes.json']) {
  copyFileSync('../twiggy_genie_v1/' + name, 'data/' + name)
}
