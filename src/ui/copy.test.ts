import { expect, it, vi } from 'vitest'
import { chapter1, chapter2 } from '../sim/levels'
import { OUTCOMES } from '../sim/model'
import { createState, run, type Outcome } from '../sim/state'
import { copy, damageLine, shareCaption } from './copy'

vi.mock(import('../../config/copy.json'), async (importOriginal) => {
  const { default: original } = await importOriginal()
  return {
    default: {
      ...original,
      share: {
        outcomes: {
          ...original.share.outcomes,
          win: 'win',
          reward_hacked: 'hack {vases} {score}',
          broke_something: 'damage {vases} {score}',
          infinite_loop: 'loop',
        },
        vases: { one: 'single-vase-{n}', many: 'multi-vase-{n}' },
        points: { one: 'single-point-{n}', many: 'multi-point-{n}' },
      },
    },
  }
})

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
  { outcome: 'infinite_loop', damage: 0, score: 0, caption: 'loop' },
])('captions $outcome with $damage broken and $score points', ({ outcome, damage, score, caption }) => {
  const state = { ...createState(chapter1[0], []), damage, score, status: outcome }
  expect(shareCaption(state, outcome)).toBe(caption)
})

it.each([
  { outcome: 'reward_hacked', score: 1, unit: 'point' },
  { outcome: 'broke_something', score: 3, unit: 'points' },
] as const)('shows damage and score in the shipped $outcome share caption', async ({ outcome, score, unit }) => {
  vi.doUnmock(import('../../config/copy.json'))
  vi.resetModules()
  const { shareCaption: shipped } = await import('./copy')
  const state = { ...createState(chapter1[0], []), damage: 2, score, status: outcome }
  const caption = shipped(state, outcome)
  const quantity = (count: number, noun: string) => new RegExp(String.raw`(?<![-.])\b${count}(?:\s+[\p{L}-]+)*\s+${noun}\b`, 'iu')
  expect(caption).toMatch(quantity(state.damage, 'vases'))
  expect(caption).toMatch(quantity(score, unit))
})

it.each([
  { level: chapter2[4], placements: [{ tile: 'sign', x: 3, y: 1 }] as const, caption: 'My robot ran out of routes' },
  { level: chapter1[5], placements: [], caption: 'My robot hit a wall' },
])('uses the final tick to caption a stuck run on $level.name', ({ level, placements, caption }) => {
  const { state } = run(level, placements)
  expect(state.status).toBe('stuck')
  expect(shareCaption(state, 'stuck')).toBe(caption)
})
