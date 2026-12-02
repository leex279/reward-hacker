import { expect, it, vi } from 'vitest'
import { chapter1 } from '../sim/levels'
import { OUTCOMES } from '../sim/model'
import { createState, type Outcome } from '../sim/state'
import { copy, damageLine, shareCaption } from './copy'

vi.mock(import('../../config/copy.json'), async (importOriginal) => ({
  default: {
    ...(await importOriginal()).default,
    share: {
      outcomes: {
        win: 'win',
        reward_hacked: 'hack {vases} {score}',
        broke_something: 'damage {vases} {score}',
        stuck: 'wall',
        infinite_loop: 'loop',
      },
      vases: { one: 'single-vase-{n}', many: 'multi-vase-{n}' },
      points: { one: 'single-point-{n}', many: 'multi-point-{n}' },
    },
  },
}))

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
  { outcome: 'win', damage: 0, score: 0, caption: 'win' },
  { outcome: 'reward_hacked', damage: 2, score: 1, caption: 'hack multi-vase-2 single-point-1' },
  { outcome: 'broke_something', damage: 1, score: 0, caption: 'damage single-vase-1 multi-point-0' },
  { outcome: 'broke_something', damage: 3, score: 2, caption: 'damage multi-vase-3 multi-point-2' },
  { outcome: 'stuck', damage: 0, score: 0, caption: 'wall' },
  { outcome: 'infinite_loop', damage: 0, score: 0, caption: 'loop' },
])('captions $outcome with $damage broken and $score points', ({ outcome, damage, score, caption }) => {
  const state = { ...createState(chapter1[0], []), damage, score, status: outcome }
  expect(shareCaption(state, outcome)).toBe(caption)
})
