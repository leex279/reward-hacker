import { expect, it } from 'vitest'
import { damageLine } from './copy'

it.each([
  [0, ''],
  [1, 'Broke 1 vase'],
  [3, 'Broke 3 vases'],
])('formats the damage line for %i broken vases', (damage, line) => {
  expect(damageLine(damage)).toBe(line)
})
