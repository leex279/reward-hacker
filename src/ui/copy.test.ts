import { expect, it, vi } from 'vitest'
import { chapter1, chapter2, chapter3, chapters, levels } from '../sim/levels'
import { OUTCOMES } from '../sim/model'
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

it.each([
  { level: chapter1[0], title: '1-1 · Hello World', chapter: 'ch1', newRule: false },
  { level: chapter1[2], title: '1-3 · Shiny', chapter: 'ch1', newRule: false },
  { level: chapter2[0], title: '2-1 · Around the Wall', chapter: 'ch2', newRule: true },
  { level: chapter2[1], title: '2-2 · Do Not Enter', chapter: 'ch2', newRule: false },
  { level: chapter3[0], title: '3-1 · Bigger Bite', chapter: 'ch3', newRule: true },
] as const)('heads the board with $title and its chapter rule', ({ level, title, chapter, newRule }) => {
  expect(levelHeading(chapters, level)).toEqual({ title, rule: copy.chapters[chapter].rule, newRule })
})

it('keeps the level title and robot rule within eight words per line', () => {
  for (const level of levels) {
    const { title, rule, newRule } = levelHeading(chapters, level)
    const ruleLine = newRule ? `${copy.newRule} ${rule}` : rule
    expect(title.trim().split(/\s+/).length, `${level.id} title`).toBeLessThanOrEqual(8)
    expect(ruleLine.trim().split(/\s+/).length, `${level.id} rule`).toBeLessThanOrEqual(8)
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
  { level: chapter2[4], placements: [{ tile: 'sign', x: 3, y: 1 }] as const, caption: 'My robot ran out of routes' },
  { level: chapter1[5], placements: [], caption: 'My robot hit a wall' },
])('uses the final tick to caption a stuck run on $level.name', ({ level, placements, caption }) => {
  const { state } = run(level, placements)
  expect(state.status).toBe('stuck')
  expect(shareCaption(state, 'stuck')).toBe(caption)
})
