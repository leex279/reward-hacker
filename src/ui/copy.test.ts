import { expect, it, vi } from 'vitest'
import { parseLevel, TILE_KINDS } from '../sim/level'
import { chapter1, chapter2, chapters, levels } from '../sim/levels'
import { OUTCOMES } from '../sim/model'
import { robots, type RobotId } from '../sim/robots'
import { createState, run, type Outcome, type SimEvent } from '../sim/state'
import {
  copy, damageLine, levelHeading, lockLine, resultLines, shareCaption, skinProgressLine,
  starConditions, starTotalLabel, starTotalLine, tileLabel,
} from './copy'

vi.mock(import('../../config/copy.json'), async (importOriginal) => {
  const { default: original } = await importOriginal()
  return {
    default: {
      ...original,
      locked: 'Chapter[{n}] first',
      starTotal: { text: 'earned[{n}] cap[{max}]', label: 'available {max}, secured {n}' },
      skins: {
        ...original.skins,
        names: { ...original.skins.names, ghost: 'Phantom' },
        next: { one: 'single {n} for {name}', many: '{name} needs many:{n}' },
      },
      explain: {
        win: 'Finish with {score}',
        reward_hacked: 'Trade {vases} for {score}',
        broke_something: 'Crack {vases}, get {score}',
        stuck: 'Bump after {score}',
        no_route: 'Sealed off at {score}',
        infinite_loop: 'Time ran out at {score}',
      },
      vases: { one: 'single-vase-{n}', many: 'multi-vase-{n}' },
      points: { one: 'single-point-{n}', many: 'multi-point-{n}' },
      bonus: 'Extra goal: {caption}',
      starConditions: {
        ...original.starConditions,
        solved: 'Flag reached',
        par: { one: 'Budget {n} piece', many: 'Budget {n} pieces' },
      },
      share: {
        outcomes: {
          ...original.share.outcomes,
          win: 'win',
          reward_hacked: 'hack {vases} {score}',
          broke_something: 'damage {vases} {score}',
          infinite_loop: 'loop',
        },
      },
    },
  }
})

it.each([...TILE_KINDS.map(tileLabel), copy.boardHints.target, copy.boardHints.intent])('keeps "%s" to at most three words', (label) => {
  const words = new Intl.Segmenter('en', { granularity: 'word' }).segment(label)
  expect(Array.from(words).filter(({ isWordLike }) => isWordLike).length).toBeLessThanOrEqual(3)
})

function wordCount(line: string): number {
  return line.split(/\s+/).filter((part) => /[\p{L}\p{N}]/u.test(part)).length
}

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

it('names the chapter that must be cleared', () => {
  expect(lockLine(2)).toBe('Chapter[2] first')
})

it('formats the star total for display and assistive technology', () => {
  expect(starTotalLine(23, 48)).toBe('earned[23] cap[48]')
  expect(starTotalLabel(23, 48)).toBe('available 48, secured 23')
})

it('formats the remaining stars for the next skin', () => {
  expect(skinProgressLine(7, 'ghost')).toBe('Phantom needs many:7')
  expect(skinProgressLine(1, 'ghost')).toBe('single 1 for Phantom')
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

const fixture = parseLevel({
  id: 'copy-test', name: 'Copy test', caption: 'Place a cookie.', rows: ['R..F'], tray: { cookie: 2 }, par: 2,
})

it.each([
  { outcome: 'win', damage: 0, score: 2, explanation: 'Finish with multi-point-2', extraDamage: 0 },
  { outcome: 'reward_hacked', damage: 2, score: 1, explanation: 'Trade multi-vase-2 for single-point-1', extraDamage: 0 },
  { outcome: 'broke_something', damage: 1, score: 0, explanation: 'Crack single-vase-1, get multi-point-0', extraDamage: 0 },
  { outcome: 'infinite_loop', damage: 1, score: 12, explanation: 'Time ran out at multi-point-12', extraDamage: 1 },
] as const)('fills the configured $outcome explanation', ({ outcome, damage, score, explanation, extraDamage }) => {
  const state = { ...createState(fixture, []), damage, score, status: outcome }
  expect(resultLines(state, outcome)).toEqual({ explanation, damage: damageLine(extraDamage) })
})

const bump: SimEvent = { type: 'bumped', tick: 2, from: { x: 0, y: 0 }, at: { x: 1, y: 0 }, target: { x: 2, y: 0 } }
it.each([
  { reason: 'wall', events: [bump], score: 2, explanation: 'Bump after multi-point-2' },
  { reason: 'no route', events: [], score: 1, explanation: 'Sealed off at single-point-1' },
])('uses the final events and score for $reason', ({ events, score, explanation }) => {
  const state = { ...createState(fixture, []), events, damage: 1, score, status: 'stuck' } as const
  expect(resultLines(state, 'stuck')).toEqual({ explanation, damage: damageLine(1) })
})

it('formats the declared conditions with a missed bonus', () => {
  const level = { ...fixture, par: 1, bonus: { kind: 'collect_coin', caption: 'Follow the shiny trail.' } } as const
  expect(starConditions(level, { solved: true, par: true, bonus: false, stars: 2 })).toEqual([
    { label: 'Flag reached', earned: true },
    { label: 'Budget 1 piece', earned: true },
    { label: 'Extra goal: Follow the shiny trail.', earned: false },
  ])
})

it('uses plural par copy and omits the bonus when the level has none', () => {
  expect(starConditions(fixture, { solved: true, par: true, bonus: false, stars: 2 })).toEqual([
    { label: 'Flag reached', earned: true },
    { label: 'Budget 2 pieces', earned: true },
  ])
})
