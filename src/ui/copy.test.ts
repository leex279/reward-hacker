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

const numberWords = 'zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve'
const amount = String.raw`(?:[+-]?(?:\d+(?:[.,]\d+)*|[.,]\d+)\+?|${numberWords}|(?:a\s+)?single|an?)`
const qualifier = String.raw`(?:all\s+but|at\s+(?:least|most)|(?:more|less|fewer)\s+than|about|almost|roughly)`
const countToken = String.raw`(?<![\p{L}\d.,+-])(?:${qualifier}\s+)?${amount}(?![\p{L}\d+]|[.,]\d)`
const phraseBoundaries = 'of|for|per|in|on|by|during|after|before|and|or|broke|lost'
const groupWords = 'both|all|half|quarter|pairs?|couples?|dozens?|hundreds?|thousands?'
const description = String.raw`(?!\b(?:${phraseBoundaries}|${groupWords}|${numberWords})\b)[\p{L}-]+`
const runContext = String.raw`(?:on|in|during|after)\s+(?:[\p{L}\d-]+\s+)*(?:run|attempt|trip)s?\b`
const vasePhrase = new RegExp([
  String.raw`(${countToken})(?:\s+${description})*\s+(vases?)\b(?!,?\s+(?:or|per)\b)`,
  String.raw`\b(vases?)\b(?:\s+[\p{L}-]+)*\s*[:×—]\s*(${countToken})(?=\s*(?:$|[.!?;])|,?\s+${runContext})`,
].join('|'), 'u')

function expectVaseQuantity(count: number) {
  const caption = damageLine(count)
  expect(caption).not.toMatch(/[{}]/)

  // Match a counted noun or a labeled total. Surrounding run context stays outside the phrase.
  const [, leadingCount, countedNoun, totalLabel, labeledCount] = caption.toLowerCase().match(vasePhrase) ?? []
  const quantity = (leadingCount ?? labeledCount)?.replace(/^(?:one|(?:a\s+)?single|an?)$/u, '1')
  expect([quantity, countedNoun ?? totalLabel], caption).toEqual([String(count), count === 1 ? 'vase' : 'vases'])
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
  { outcome: 'reward_hacked', damage: 2, score: 1 },
  { outcome: 'reward_hacked', damage: 3, score: 2 },
  { outcome: 'broke_something', damage: 1, score: 3 },
  { outcome: 'broke_something', damage: 1, score: 0 },
  { outcome: 'broke_something', damage: 3, score: 0 },
] as const)('shows $damage broken and score $score in the shipped $outcome share caption', async ({ outcome, damage, score }) => {
  vi.doUnmock(import('../../config/copy.json'))
  vi.resetModules()
  const { shareCaption: shipped } = await import('./copy')
  const state = { ...createState(chapter1[0], []), damage, score, status: outcome }
  const caption = shipped(state, outcome)
  // Pair each count with its next unit through wording and punctuation.
  const quantities = Array.from(
    caption.toLowerCase().matchAll(/(?<![-.])\b(\d+|one)\b(?:[\s\p{P}]+(?!one\b)\p{L}+)*?[\s\p{P}]+(vases?|points?)\b/gu),
    ([, count, unit]) => `${count === 'one' ? '1' : count} ${unit}`,
  )
  expect(quantities, caption).toContain(`${damage} ${damage === 1 ? 'vase' : 'vases'}`)
  expect(quantities, caption).toContain(`${score} ${score === 1 ? 'point' : 'points'}`)
})

it.each([
  { level: chapter2[4], placements: [{ tile: 'sign', x: 3, y: 1 }] as const, caption: 'My robot ran out of routes' },
  { level: chapter1[5], placements: [], caption: 'My robot hit a wall' },
])('uses the final tick to caption a stuck run on $level.name', ({ level, placements, caption }) => {
  const { state } = run(level, placements)
  expect(state.status).toBe('stuck')
  expect(shareCaption(state, 'stuck')).toBe(caption)
})
