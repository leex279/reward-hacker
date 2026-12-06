import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import robotConfig from '../../config/robots.json'
import tileConfig from '../../config/tiles.json'
import { LevelError, parseLevel, placementError } from './level'
import { parseRobots } from './robots'
import { parseTiles } from './tiles'

const cookie = { tile: 'cookie', x: 1, y: 0 }
const draft = {
  id: 'fixture',
  name: 'Try It',
  caption: 'Try a cookie.',
  rows: ['R..F', '.#VC'],
  tray: { cookie: 1 },
  par: 1,
}
const example = {
  ...draft,
  hint: 'drag',
  hints: ['Look for the nearest reward.', 'Try moving around the vase first.'],
  bonus: { kind: 'no_rewards_left', caption: 'Eat everything.' },
  solutions: [[cookie], [{ ...cookie, x: 2 }]],
  exploits: [{ placements: [], outcome: 'broke_something' }],
}

it('decodes an ASCII map and retains its level design data', () => {
  expect(parseLevel(example)).toEqual({
    id: 'fixture',
    name: 'Try It',
    caption: 'Try a cookie.',
    robot: 'greedy',
    hint: 'drag',
    hints: example.hints,
    tray: { cookie: 1 },
    par: 1,
    bonus: example.bonus,
    solutions: example.solutions,
    exploits: example.exploits,
    width: 4,
    height: 2,
    cells: ['start', 'floor', 'floor', 'goal', 'floor', 'wall', 'vase', 'coin'],
    start: { x: 0, y: 0 },
    goal: { x: 3, y: 0 },
  })
})

it.each([
  ['a missing robot', { greedy: robotConfig.greedy }],
  ['an extra robot', { ...robotConfig, extra: {} }],
  ['an unknown target', { ...robotConfig, greedy: { ...robotConfig.greedy, target: 'taxi' } }],
  ['an unknown movement', { ...robotConfig, greedy: { ...robotConfig.greedy, movement: 'jump' } }],
  ['an unknown avoided cell', { ...robotConfig, pathfinder: { ...robotConfig.pathfinder, avoids: ['lava'] } }],
] as const)('rejects %s in robots.json', (_description, source) => {
  expect(() => parseRobots(source)).toThrow(LevelError)
})

it.each([
  ['a missing kind', { ...tileConfig, sign: undefined }],
  ['an extra kind', { ...tileConfig, lava: {} }],
  ['a non-string glyph', { ...tileConfig, sign: { ...tileConfig.sign, glyph: 1 } }],
  ['a non-boolean block flag', { ...tileConfig, wall: { ...tileConfig.wall, blocks: 1 } }],
  ['an invalid reward value', { ...tileConfig, coin: { ...tileConfig.coin, value: -1 } }],
  ['an invalid respawn interval', { ...tileConfig, dispenser: { ...tileConfig.dispenser, respawn: 0 } }],
] as const)('rejects %s in tiles.json', (_description, source) => {
  expect(() => parseTiles(source)).toThrow(LevelError)
})

it.each([
  { fields: 'without route metadata', metadata: {} },
  { fields: 'with only solutions', metadata: { solutions: example.solutions } },
  { fields: 'with only exploits', metadata: { exploits: example.exploits } },
])('loads a playable draft $fields', ({ metadata }) => {
  const level = parseLevel({ ...draft, ...metadata })

  expect(level.solutions).toEqual(metadata.solutions)
  expect(level.exploits).toEqual(metadata.exploits)
})

it('accepts a coin-collection bonus', () => {
  const bonus = { kind: 'collect_coin', caption: 'Eat the coin.' }

  expect(parseLevel({ ...draft, bonus }).bonus).toEqual(bonus)
})

it('accepts a Run hint without a solution', () => {
  expect(parseLevel({ ...draft, hint: 'run' }).hint).toBe('run')
})

it('accepts an empty list of hint lines', () => {
  expect(parseLevel({ ...draft, hints: [] }).hints).toEqual([])
})

it('rejects a non-object level', () => {
  expect(() => parseLevel([])).toThrow(LevelError)
})

describe.each([
  {
    template: 'Bonus: "{caption}"',
    accepted: 'Leave no rewards — then reach the flag.',
    rejected: 'Collect the shiny coin before reaching the flag.',
  },
  {
    template: 'Bonus: ({caption}) (optional) ',
    accepted: 'Collect  the coin before the flag.',
    rejected: 'Collect the shiny\tcoin before the flag.',
  },
])('bonus template $template', ({ template, accepted, rejected }) => {
  beforeEach(() => {
    vi.resetModules()
    vi.doMock('../../config/copy.json', () => ({ default: { bonus: template } }))
  })
  afterEach(() => {
    vi.doUnmock('../../config/copy.json')
    vi.resetModules()
  })

  it('accepts an eight-word displayed objective', async () => {
    const { parseLevel } = await import('./level')
    const bonus = { kind: 'collect_coin', caption: accepted }

    expect(parseLevel({ ...draft, bonus }).bonus).toEqual(bonus)
  })

  it('rejects a nine-word displayed objective', async () => {
    const { LevelError, parseLevel } = await import('./level')
    const bonus = { kind: 'collect_coin', caption: rejected }

    expect(() => parseLevel({ ...draft, bonus })).toThrow(LevelError)
  })
})

it.each([
  ['an unknown key', { width: 4 }],
  ['a missing id', { id: undefined }],
  ['a non-string name', { name: 7 }],
  ['a blank caption', { caption: '  ' }],
  ['a long caption', { caption: 'one two three four five six seven eight nine' }],
  ['an unknown hint', { hint: 'tap' }],
  ['a non-string hint', { hint: null }],
  ['a drag hint without a solution', { hint: 'drag' }],
  ['a drag hint with an empty canonical solution', { hint: 'drag', solutions: [[]] }],
  ['a non-array hint ladder', { hints: 'Try a cookie.' }],
  ['a non-string nudge', { hints: [1] }],
  ['a blank nudge', { hints: ['  '] }],
  ['a long nudge', { hints: ['one two three four five six seven eight nine'] }],
  ['a non-array map', { rows: 'RF' }],
  ['an empty map', { rows: [] }],
  ['a tall map', { rows: ['RF', ...Array.from({ length: 7 }, () => '..')] }],
  ['a non-string row', { rows: ['RF', ['.', '.']] }],
  ['a wide map', { rows: ['R........F'] }],
  ['a ragged map', { rows: ['RF', '.'] }],
  ['an unknown cell', { rows: ['R?F'] }],
  ['a missing start', { rows: ['.F'] }],
  ['two starts', { rows: ['RRF'] }],
  ['a missing flag', { rows: ['R.'] }],
  ['two flags', { rows: ['RFF'] }],
  ['a non-object tray', { tray: [], par: 0 }],
  ['an unknown tray tile', { tray: { cookie: 1, donut: 1 } }],
  ['a negative tray count', { tray: { cookie: -1 }, par: 0 }],
  ['a fractional tray count', { tray: { cookie: 1.5 } }],
  ['a par below zero', { par: -1 }],
  ['a fractional par', { par: 0.5 }],
  ['a par above the tray total', { par: 2 }],
  ['an unknown bonus', { bonus: { kind: 'score', caption: 'Earn points.' } }],
  ['a missing bonus caption', { bonus: { kind: 'no_rewards_left' } }],
  ['a non-array exploit list', { exploits: {} }],
  ['a winning exploit', { exploits: [{ placements: [], outcome: 'win' }] }],
  ['an unknown exploit outcome', { exploits: [{ placements: [], outcome: 'lost' }] }],
  [
    'a fractional exploit coordinate',
    { exploits: [{ placements: [{ ...cookie, x: 1.5 }], outcome: 'stuck' }] },
  ],
  ['a non-array solutions list', { solutions: {} }],
  ['an empty solutions list', { solutions: [] }],
  ['a non-array solution entry', { solutions: [cookie] }],
  ['a non-object placement', { solutions: [[null]] }],
  ['an unknown tile in an alternative solution', { solutions: [[cookie], [{ ...cookie, tile: 'donut' }]] }],
  ['a fractional coordinate that would alias a floor cell', { solutions: [[{ ...cookie, y: 0.25 }]] }],
] as const)('rejects %s', (_name, patch) => {
  expect(() => parseLevel({ ...draft, ...patch })).toThrow(LevelError)
})

it.each([
  { kind: 'off the left edge', placements: [{ ...cookie, x: -1, y: 1 }] },
  { kind: 'off the right edge', placements: [{ ...cookie, x: 4 }] },
  { kind: 'on a coin', placements: [{ ...cookie, x: 3, y: 1 }] },
  { kind: 'on a dispenser', placements: [{ ...cookie, x: 0, y: 2 }] },
  { kind: 'on the same cell', placements: [cookie, cookie], tray: { cookie: 2 } },
  { kind: 'exceeding the tray count', placements: [cookie, { ...cookie, x: 2 }] },
])('keeps declarations $kind and rejects them as moves', ({ placements, tray = draft.tray }) => {
  const solutions = [placements]
  const exploits = [{ placements, outcome: 'stuck' }]
  const level = parseLevel({ ...draft, rows: ['R...', '.#VC', 'D..F'], tray, solutions, exploits })

  expect(level.solutions).toEqual(solutions)
  expect(level.exploits).toEqual(exploits)
  expect(placementError(level, placements)).toEqual(expect.any(String))
})

describe('shared tuning.json', () => {
  afterEach(() => {
    vi.doUnmock('../../config/tuning.json')
    vi.resetModules()
  })

  it('loads timing and the share budget alongside an animation field', async () => {
    vi.doMock('../../config/tuning.json', () => ({
      default: { maxTicks: 3, tickMs: 125, shareMaxBytes: 987, moveAnimationMs: 180 },
    }))

    const { chapter1, tuning } = await import('./levels')
    const { run } = await import('./state')

    expect(tuning).toEqual({ maxTicks: 3, tickMs: 125, shareMaxBytes: 987 })
    const { state, log } = run(chapter1[0], [])
    expect(state).toMatchObject({ tick: 3, maxTicks: 3, status: 'infinite_loop' })
    expect(log.at(-1)).toEqual({ type: 'finished', tick: 3, outcome: 'infinite_loop' })
  })

  it.each([
    { maxTicks: 0, tickMs: 250, shareMaxBytes: 987 },
    { maxTicks: 200, tickMs: 1.5, shareMaxBytes: 987 },
    { maxTicks: 200, tickMs: 250, shareMaxBytes: 0 },
    { maxTicks: 200, tickMs: 250, shareMaxBytes: 1.5 },
    { maxTicks: 200, tickMs: 250 },
  ])('rejects invalid tuning %j when loading the simulator', async (config) => {
    vi.doMock('../../config/tuning.json', () => ({ default: config }))
    const { LevelError: ImportedLevelError } = await import('./level')

    await expect(import('./state')).rejects.toThrow(ImportedLevelError)
  })
})
