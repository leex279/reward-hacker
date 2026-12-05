import { expect, it, vi } from 'vitest'
import { chapter1, chapter2 } from '../sim/levels'
import { OUTCOMES } from '../sim/model'
import { robots, type RobotId } from '../sim/robots'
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

const vaseQuantityTokens = new RegExp([
  String.raw`(?<![\p{L}\d])[+-]?(?:\d+(?:[.,]\d+)*|[.,]\d+)\+?(?![\p{L}\d])`,
  String.raw`\b(?:vases?|zero|one|single|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b`,
  String.raw`\b(?:both|pair|couple|half|quarter|dozens?|hundreds?|thousands?)\b`,
  String.raw`\b(?:all\s+but|at\s+(?:least|most)|(?:more|less|fewer)\s+than|or\s+(?:more|less|fewer))\b`,
].join('|'), 'gu')
const runNumber = /\brun\s+(?:number\s+)?#?\s*\d+\b|\b\d+\s+runs?\s+ago\b/gu

function expectVaseQuantity(count: number) {
  const caption = damageLine(count)
  expect(caption).not.toMatch(/[{}]/)

  // Compare just the noun and quantity tokens, regardless of their order or punctuation.
  const phrase = caption.toLowerCase().replace(runNumber, '')
    .split(/[.!?;]\s+/u).filter((part) => /\bvases?\b/u.test(part)).join(' ')
  const tokens = phrase.match(vaseQuantityTokens) ?? []
  if (tokens.length === 1 && /\ban?\b(?:\s+[\p{L}-]+)*\s+vase\b/u.test(phrase)) tokens.push('one')
  const quantity = tokens.map((token) => token === 'one' || token === 'single' ? '1' : token).sort()
  expect(quantity, caption).toEqual([String(count), count === 1 ? 'vase' : 'vases'])
}

it('renders the shipped singular caption as one vase', () => {
  expectVaseQuantity(1)
})

it('renders each count in the shipped plural caption', () => {
  expect(copy.damage.many.split('{n}'), 'Plural vase caption must contain exactly one {n}').toHaveLength(2)
  for (const count of [2, 3, 12]) expectVaseQuantity(count)
})

it('configures a distinct nonblank heading for every simulation outcome', () => {
  const headings = OUTCOMES.map((outcome) => copy.outcomes[outcome].trim())
  expect(headings).not.toContain('')
  expect(new Set(headings).size).toBe(OUTCOMES.length)
})

it('provides short hint copy and a nudge for each robot', () => {
  const { robots: nudges, cells, ...lines } = copy.hints
  const robotLines = (Object.keys(robots) as RobotId[]).map((robot) => nudges[robot])
  for (const line of [...Object.values(lines), ...Object.values(cells), ...robotLines]) {
    expect(typeof line).toBe('string')
    expect(line.trim()).not.toBe('')
    expect(line.trim().split(/\s+/).length).toBeLessThanOrEqual(8)
  }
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
