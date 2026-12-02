import { expect, it, vi } from 'vitest'
import { OUTCOMES } from '../sim/model'
import { copy, damageLine } from './copy'

vi.mock(import('../../config/copy.json'), async (importOriginal) => {
  const { default: data } = await importOriginal()
  return {
    default: { ...data, damage: { one: 'One chipped vase', many: '{n} chipped vases in the run' } },
  }
})

it.each([
  [0, ''],
  [1, 'One chipped vase'],
  [3, '3 chipped vases in the run'],
])('formats the damage line for %i broken vases', (damage, line) => {
  expect(damageLine(damage)).toBe(line)
})

it('configures a distinct nonblank heading for every simulation outcome', () => {
  const headings = OUTCOMES.map((outcome) => copy.outcomes[outcome].trim())
  expect(headings).not.toContain('')
  expect(new Set(headings).size).toBe(OUTCOMES.length)
})
