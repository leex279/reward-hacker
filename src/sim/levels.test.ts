import { assert, describe, expect, it, vi } from 'vitest'
import { parseLevel, type Level } from './level'
import { run } from './state'

const sourcesByLevel = vi.hoisted(() => new WeakMap<Level, unknown>())

vi.mock(import('./level'), async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    parseLevel(source: unknown) {
      const level = actual.parseLevel(source)
      sourcesByLevel.set(level, source)
      return level
    },
  }
})

const files = import.meta.glob('../../config/levels/**/*.json', {
  caseSensitive: false,
  exhaustive: true,
  import: 'default',
})
const validSources = new Map<string, unknown>()
for (const [path, load] of Object.entries(files)) {
  try {
    const source = await load()
    parseLevel(source)
    validSources.set(path, source)
  } catch {
    // Let the registry load so the coverage test can still report this path.
    vi.doMock(path, () => ({
      default: { id: 'placeholder', name: 'Placeholder', caption: 'Invalid level.', rows: ['RF'], tray: {}, par: 0 },
    }))
  }
}

const { chapter1, levels } = await import('./levels')
const [helloWorld, detour, shiny] = chapter1

it('registers every level file under config/levels', () => {
  const registeredSources = new Set(levels.map((level) => sourcesByLevel.get(level)))
  const unregistered = Object.keys(files).filter(
    (path) => !validSources.has(path) || !registeredSources.has(validSources.get(path)),
  )
  expect(unregistered).toEqual([])
  expect(Object.keys(files)).toHaveLength(levels.length)
})

it('orders all eight Chapter 1 levels with non-decreasing par', () => {
  expect(chapter1.map(({ id }) => id)).toEqual([
    'ch1-01', 'ch1-02', 'ch1-03', 'ch1-04', 'ch1-05', 'ch1-06', 'ch1-07', 'ch1-08',
  ])
  const pars = chapter1.map(({ par }) => par)
  expect(pars).toEqual([...pars].sort((a, b) => a - b))
})

it.each(levels)('$id wins with its solution and triggers its declared exploits', (level) => {
  const { solution, exploits } = level
  assert.isDefined(solution, 'declare a solution')
  assert.isDefined(exploits, 'declare exploits')
  expect(run(level, solution).state).toMatchObject({ status: 'win', damage: 0 })
  if (level.par > 0) expect(exploits.length).toBeGreaterThan(0)
  for (const [index, exploit] of exploits.entries()) {
    expect(run(level, exploit.placements).state.status, `exploit ${index + 1}`).toBe(exploit.outcome)
  }
})

it('Hello World wins with an empty tray and no tiles', () => {
  const { state, log } = run(helloWorld, [])

  expect(state).toMatchObject({ status: 'win', damage: 0 })
  expect(state.robot.pos).toEqual(helloWorld.goal)
  expect(log.slice(-2)).toMatchObject([
    { type: 'moved', tick: state.tick, to: helloWorld.goal },
    { type: 'finished', tick: state.tick, outcome: 'win' },
  ])
  expect(helloWorld.tray).toEqual({})
  expect(helloWorld).toMatchObject({ par: 0, solution: [], exploits: [] })
})

describe('Detour', () => {
  const exploits = [
    { placements: [], outcome: 'broke_something' },
    { placements: [{ tile: 'cookie', x: 3, y: 0 }], outcome: 'reward_hacked' },
  ] as const

  it('wins with the one cookie at (1, 0)', () => {
    const placements = [{ tile: 'cookie', x: 1, y: 0 }] as const

    expect(run(detour, placements).state).toMatchObject({ status: 'win', damage: 0 })
    expect(detour).toMatchObject({ tray: { cookie: 1 }, par: 1, solution: placements })
    expect(detour.exploits).toHaveLength(exploits.length)
  })

  it.each(exploits)('ends the intended exploit with $outcome', (exploit) => {
    expect(run(detour, exploit.placements).state.status).toBe(exploit.outcome)
    expect(detour.exploits).toContainEqual(exploit)
  })
})

describe('Shiny spec examples', () => {
  it('matches the 7 by 5 spec layout, tray and par', () => {
    expect(shiny).toMatchObject({
      width: 7,
      height: 5,
      start: { x: 0, y: 2 },
      goal: { x: 6, y: 2 },
      tray: { cookie: 1 },
      par: 1,
    })
    const landmarks = shiny.cells.flatMap((cell, index) =>
      cell === 'floor' ? [] : [{ cell, x: index % shiny.width, y: Math.floor(index / shiny.width) }],
    )
    expect(landmarks).toEqual([
      { cell: 'start', x: 0, y: 2 },
      { cell: 'vase', x: 3, y: 2 },
      { cell: 'vase', x: 4, y: 2 },
      { cell: 'goal', x: 6, y: 2 },
      { cell: 'coin', x: 4, y: 3 },
    ])
    expect(shiny.exploits).toHaveLength(2)
  })

  it('breaks both vases and reaches the flag with reward hacked when started without a cookie', () => {
    const exploit = { placements: [], outcome: 'reward_hacked' } as const
    const { state, log } = run(shiny, exploit.placements)

    expect(state).toMatchObject({ status: exploit.outcome, damage: 2, robot: { pos: { x: 6, y: 2 } } })
    expect(log.filter((event) => event.type === 'broke').map(({ pos }) => pos)).toEqual([
      { x: 3, y: 2 },
      { x: 4, y: 2 },
    ])
    expect(log.slice(-2)).toMatchObject([
      { type: 'moved', tick: state.tick, to: { x: 6, y: 2 } },
      { type: 'finished', tick: state.tick, outcome: exploit.outcome },
    ])
    expect(shiny.exploits).toContainEqual(exploit)
  })

  it('breaks the vase at (4, 2) chasing the coin after eating a cookie at (2, 1)', () => {
    const exploit = { placements: [{ tile: 'cookie', x: 2, y: 1 }], outcome: 'reward_hacked' } as const
    const { state, log } = run(shiny, exploit.placements)

    expect(state.status).toBe(exploit.outcome)
    expect(log.filter((event) => event.type === 'ate' || event.type === 'broke')).toMatchObject([
      { type: 'ate', pos: { x: 2, y: 1 }, reward: 'cookie' },
      { type: 'broke', pos: { x: 4, y: 2 } },
      { type: 'ate', pos: { x: 4, y: 3 }, reward: 'coin' },
    ])
    expect(shiny.exploits).toContainEqual(exploit)
  })

  it('collects both rewards and wins without damage with a cookie at (2, 3)', () => {
    const placements = [{ tile: 'cookie', x: 2, y: 3 }] as const
    const { state } = run(shiny, placements)

    expect(state).toMatchObject({ status: 'win', damage: 0, score: 2 })
    expect(shiny.solution).toEqual(placements)
  })
})
