import { expect, it, vi } from 'vitest'
import { TILE_KINDS, type TileKind } from '../sim/level'
import { chapter1, chapter2 } from '../sim/levels'
import { OUTCOMES } from '../sim/model'
import { createState, run, type Outcome } from '../sim/state'
import { copy, damageLine, shareCaption, tileLabel } from './copy'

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

const trayLabels: Record<TileKind, string> = { cookie: 'Cookie · 1', sign: "Don't sign", cake: 'Cake · 3' }

it.each(TILE_KINDS)('labels the %s tray tile in at most three words', (kind) => {
  const label = tileLabel(kind)
  expect(label).toBe(trayLabels[kind])
  expect(label.split(/\s+/).filter((word) => word !== '·').length).toBeLessThanOrEqual(3)
})

it.each(Object.values(copy.hints))('keeps the "%s" hint to three words', (hint) => {
  expect(hint.trim().split(/\s+/).length).toBeLessThanOrEqual(3)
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
  { level: chapter2[4], placements: [{ tile: 'sign', x: 3, y: 1 }] as const, caption: 'My robot ran out of routes' },
  { level: chapter1[5], placements: [], caption: 'My robot hit a wall' },
])('uses the final tick to caption a stuck run on $level.name', ({ level, placements, caption }) => {
  const { state } = run(level, placements)
  expect(state.status).toBe('stuck')
  expect(shareCaption(state, 'stuck')).toBe(caption)
})
