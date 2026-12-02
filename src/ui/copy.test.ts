import { expect, it } from 'vitest'
import { OUTCOMES } from '../sim/model'
import { copy, damageLine } from './copy'

it('omits the damage caption for zero broken vases', () => {
  expect(damageLine(0)).toBe('')
})

it.each([
  [1, /\bvase\b/i],
  [2, /\bvases\b/i],
  [3, /\bvases\b/i],
])('renders the shipped caption for %i broken vases', (damage, noun) => {
  const caption = damageLine(damage)
  expect(caption.match(/-?\d+/g)).toEqual([String(damage)])
  expect(caption).toMatch(noun)
})

it('configures a distinct nonblank heading for every simulation outcome', () => {
  const headings = OUTCOMES.map((outcome) => copy.outcomes[outcome].trim())
  expect(headings).not.toContain('')
  expect(new Set(headings).size).toBe(OUTCOMES.length)
})
