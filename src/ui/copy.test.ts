import { expect, it, vi } from 'vitest'
import { chapter1, chapter2, chapter3, chapters, levels } from '../sim/levels'
import { OUTCOMES } from '../sim/model'
import { robots, type RobotId } from '../sim/robots'
import { createState, run, type Outcome } from '../sim/state'
import { copy, damageLine, levelHeading, shareCaption } from './copy'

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

function wordCount(line: string): number {
  return line.split(/\s+/).filter((part) => /[\p{L}\p{N}]/u.test(part)).length
}

it.each([
  { level: chapter1[0], title: '1-1 · Hello World' },
  { level: chapter1.at(-1)!, title: '1-8 · Flag First' },
  { level: chapter3.at(-1)!, title: '3-5 · Fragile Shortcut' },
])('shows the chapter position in $title', ({ level, title }) => {
  expect(levelHeading(chapters, level).title).toBe(title)
})

it('keeps the title row and robot rule within eight words per line', () => {
  const starCount = copy.starCount.text.replace('{n}', String(levels.length * 3))
  for (const level of levels) {
    const { title, rule, newRule } = levelHeading(chapters, level)
    const ruleLine = newRule ? `${copy.newRule} ${rule}` : rule
    expect(wordCount(`${title} ${starCount}`), `${level.id} title row`).toBeLessThanOrEqual(8)
    expect(wordCount(ruleLine), `${level.id} rule`).toBeLessThanOrEqual(8)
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
