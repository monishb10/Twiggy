import { readFileSync } from 'node:fs'
import { join } from 'node:path'

function readData(file) {
  return JSON.parse(readFileSync(join(process.cwd(), 'data', file), 'utf8'))
}

export const restaurants = readData('restaurants.json')
export const dishes = readData('dishes.json')
