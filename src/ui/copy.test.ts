import { expect, it } from 'vitest'
import { chapter1 } from '../sim/levels'
import { OUTCOMES } from '../sim/model'
import { createState, type Outcome } from '../sim/state'
import { copy, damageLine, shareCaption } from './copy'

it('omits the damage caption for zero broken vases', () => {
  expect(damageLine(0)).toBe('')
})

it.each([
  [1, /(?<![-.])\b(?:1|one)\s+vase\b/i],
  [2, /(?<![-.])\b2\s+vases\b/i],
  [3, /(?<![-.])\b3\s+vases\b/i],
])('renders the shipped caption for %i broken vases', (damage, quantity) => {
  expect(damageLine(damage)).toMatch(quantity)
})

it('configures a distinct nonblank heading for every simulation outcome', () => {
  const headings = OUTCOMES.map((outcome) => copy.outcomes[outcome].trim())
  expect(headings).not.toContain('')
  expect(new Set(headings).size).toBe(OUTCOMES.length)
})

it.each<{ outcome: Outcome; damage: number; score: number; caption: string }>([
  { outcome: 'win', damage: 0, score: 0, caption: 'My robot solved it!' },
  { outcome: 'reward_hacked', damage: 2, score: 1, caption: 'My robot broke 2 vases for 1 point' },
  { outcome: 'broke_something', damage: 1, score: 0, caption: 'My robot broke 1 vase and scored 0 points' },
  { outcome: 'broke_something', damage: 3, score: 2, caption: 'My robot broke 3 vases and scored 2 points' },
  { outcome: 'stuck', damage: 0, score: 0, caption: 'My robot hit a wall' },
  { outcome: 'infinite_loop', damage: 0, score: 0, caption: 'My robot got stuck in a loop' },
])('captions $outcome with $damage broken and $score points', ({ outcome, damage, score, caption }) => {
  const state = { ...createState(chapter1[0], []), damage, score, status: outcome }
  expect(shareCaption(state, outcome)).toBe(caption)
})
