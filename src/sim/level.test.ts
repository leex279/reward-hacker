import { afterEach, describe, expect, it, vi } from 'vitest'
import { LevelError, parseLevel } from './level'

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
  bonus: { kind: 'no_rewards_left', caption: 'Eat everything.' },
  solution: [cookie],
  exploits: [{ placements: [], outcome: 'broke_something' }],
}

it('decodes an ASCII map and retains its level design data', () => {
  expect(parseLevel(example)).toEqual({
    id: 'fixture',
    name: 'Try It',
    caption: 'Try a cookie.',
    hint: 'drag',
    tray: { cookie: 1 },
    par: 1,
    bonus: example.bonus,
    solution: example.solution,
    exploits: example.exploits,
    width: 4,
    height: 2,
    cells: ['start', 'floor', 'floor', 'goal', 'floor', 'wall', 'vase', 'coin'],
    start: { x: 0, y: 0 },
    goal: { x: 3, y: 0 },
  })
})

it.each([
  { fields: 'without route metadata', metadata: {} },
  { fields: 'with only a solution', metadata: { solution: example.solution } },
  { fields: 'with only exploits', metadata: { exploits: example.exploits } },
])('loads a playable draft $fields', ({ metadata }) => {
  const level = parseLevel({ ...draft, ...metadata })

  expect(level.solution).toEqual(metadata.solution)
  expect(level.exploits).toEqual(metadata.exploits)
})

it('accepts a coin-collection bonus', () => {
  const bonus = { kind: 'collect_coin', caption: 'Eat the coin.' }

  expect(parseLevel({ ...draft, bonus }).bonus).toEqual(bonus)
})

it('accepts a Run hint without a solution', () => {
  expect(parseLevel({ ...draft, hint: 'run' }).hint).toBe('run')
})

it('rejects a non-object level', () => {
  expect(() => parseLevel([])).toThrow(LevelError)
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
  ['a drag hint with an empty solution', { hint: 'drag', solution: [] }],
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
  ['an unknown tray tile', { tray: { cookie: 1, cake: 1 } }],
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
    'an invalid exploit placement',
    { exploits: [{ placements: [{ ...cookie, x: 3, y: 1 }], outcome: 'stuck' }] },
  ],
  ['a non-array solution', { solution: {} }],
  ['a non-object placement', { solution: [null] }],
  ['an unknown placed tile', { solution: [{ ...cookie, tile: 'cake' }] }],
  ['a fractional coordinate that would alias a floor cell', { solution: [{ ...cookie, y: 0.25 }] }],
  [
    'a column left of the row that would alias a floor cell',
    { rows: ['R...', '...F'], solution: [{ ...cookie, x: -1, y: 1 }] },
  ],
  ['a column beyond the row that would alias a floor cell', { solution: [{ ...cookie, x: 4 }] }],
  ['a tile on a coin', { solution: [{ ...cookie, x: 3, y: 1 }] }],
  ['overlapping placements with room in the tray', { tray: { cookie: 2 }, solution: [cookie, cookie] }],
  ['too many tiles for the tray', { solution: [cookie, { ...cookie, x: 2 }] }],
] as const)('rejects %s', (_name, patch) => {
  expect(() => parseLevel({ ...draft, ...patch })).toThrow(LevelError)
})

describe('shared tuning.json', () => {
  afterEach(() => {
    vi.doUnmock('../../config/tuning.json')
    vi.resetModules()
  })

  it('loads the simulation timing alongside an animation field', async () => {
    vi.doMock('../../config/tuning.json', () => ({
      default: { maxTicks: 3, tickMs: 125, moveAnimationMs: 180 },
    }))

    const { chapter1, tuning } = await import('./levels')
    const { run } = await import('./state')

    expect(tuning).toEqual({ maxTicks: 3, tickMs: 125 })
    const { state, log } = run(chapter1[0], [])
    expect(state).toMatchObject({ tick: 3, maxTicks: 3, status: 'infinite_loop' })
    expect(log.at(-1)).toEqual({ type: 'finished', tick: 3, outcome: 'infinite_loop' })
  })

  it.each([
    { maxTicks: 0, tickMs: 250 },
    { maxTicks: 200, tickMs: 1.5 },
  ])('rejects invalid tuning %j when loading the simulator', async (config) => {
    vi.doMock('../../config/tuning.json', () => ({ default: config }))
    const { LevelError: ImportedLevelError } = await import('./level')

    await expect(import('./state')).rejects.toThrow(ImportedLevelError)
  })
})
