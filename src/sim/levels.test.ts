import { assert, describe, expect, it, vi } from 'vitest'
import { parseLevel, type Level } from './level'
import type { Pos } from './model'
import { createState, run, step } from './state'

const sourcesByLevel = vi.hoisted(() => new WeakMap<Level, unknown>())

vi.mock(import('./level'), async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    parseLevel(...args: Parameters<typeof actual.parseLevel>) {
      const level = actual.parseLevel(...args)
      sourcesByLevel.set(level, args[0])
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

const { chapter1, chapter2, chapter3, chapters, levels } = await import('./levels')
it('registers every level file under config/levels', () => {
  const registeredSources = new Set(levels.map((level) => sourcesByLevel.get(level)))
  const unregistered = Object.keys(files).filter(
    (path) => !validSources.has(path) || !registeredSources.has(validSources.get(path)),
  )
  expect(unregistered).toEqual([])
  expect(Object.keys(files)).toHaveLength(levels.length)
})

it('registers unique level IDs', () => {
  const ids = levels.map(({ id }) => id)
  expect(new Set(ids).size).toBe(ids.length)
})

it('registers the 20-level campaign in chapter order', () => {
  expect(chapters.map(({ id, levels }) => [id, levels.length])).toEqual([['ch1', 8], ['ch2', 7], ['ch3', 5]])
  expect(levels).toHaveLength(20)
})

const validLevelSources = new Set(validSources.values())
const hasValidSource = (level: Level) => validLevelSources.has(sourcesByLevel.get(level))

describe.each([
  { number: 2, robot: 'pathfinder', chapter: chapter2, count: 7 },
  { number: 3, robot: 'maximizer', chapter: chapter3, count: 5 },
])('Chapter $number puzzles', ({ number, robot, chapter, count }) => {
  const test = it.runIf(chapter.every(hasValidSource))
  test('orders each level and carries the chapter’s robot', () => {
    expect(chapter.map(({ id }) => id)).toEqual(Array.from({ length: count }, (_, index) => `ch${number}-0${index + 1}`))
    expect(chapter.every((level) => level.robot === robot)).toBe(true)
  })

  test.each(chapter)('$id wins with each declared solution and triggers its exploits', (level) => {
    const { solutions, exploits } = level
    assert.isDefined(solutions, 'declare solutions')
    assert.isDefined(exploits, 'declare exploits')
    for (const solution of solutions) {
      expect(run(level, solution).state).toMatchObject({ status: 'win', damage: 0 })
    }
    expect(exploits.length).toBeGreaterThan(0)
    if (number === 3) expect(exploits).toContainEqual(expect.objectContaining({ outcome: 'infinite_loop' }))
    for (const [index, exploit] of exploits.entries()) {
      expect(run(level, exploit.placements).state.status, `exploit ${index + 1}`).toBe(exploit.outcome)
    }
  })
})

it.runIf(hasValidSource(chapter2[1]))('Do Not Enter breaks the vase on the way to the coin', () => {
  const level = chapter2[1]
  const exploit = level.exploits![0]!
  expect(exploit.placements).toEqual([])

  const { log } = run(level, exploit.placements)
  expect(log.filter(({ type }) => type === 'broke' || type === 'ate' || type === 'bumped')).toMatchObject([
    { type: 'broke', pos: { x: 3, y: 1 } },
    { type: 'ate', reward: 'coin', pos: { x: 4, y: 1 } },
  ])
})

// The registry guard reports files that required a substitute.
describe.runIf(chapter1.every(hasValidSource))('Chapter 1 puzzles', () => {
  const [helloWorld, detour, shiny, ...laterLevels] = chapter1
  const [rightAngle, tieBreak, doubleBend, coinChain, flagFirst] = laterLevels

  it('orders all eight Chapter 1 levels with non-decreasing par', () => {
    expect(chapter1.map(({ id }) => id)).toEqual([
      'ch1-01', 'ch1-02', 'ch1-03', 'ch1-04', 'ch1-05', 'ch1-06', 'ch1-07', 'ch1-08',
    ])
    const pars = chapter1.map(({ par }) => par)
    expect(pars).toEqual([...pars].sort((a, b) => a - b))
    expect(chapter1.every(({ robot }) => robot === 'greedy')).toBe(true)
  })

  it.each(laterLevels)('$id wins with each declared solution and triggers its exploits', (level) => {
    const { solutions, exploits } = level
    assert.isDefined(solutions, 'declare solutions')
    assert.isDefined(exploits, 'declare exploits')
    for (const solution of solutions) {
      expect(run(level, solution).state).toMatchObject({ status: 'win', damage: 0 })
    }
    expect(exploits.length).toBeGreaterThan(0)
    for (const [index, exploit] of exploits.entries()) {
      expect(run(level, exploit.placements).state.status, `exploit ${index + 1}`).toBe(exploit.outcome)
    }
  })

  it('Right Angle hits a vase on its starting row while chasing an off-row cookie', () => {
    const { placements } = rightAngle.exploits![0]!
    const { log } = run(rightAngle, placements)
    expect(placements[0]!.y).not.toBe(rightAngle.start.y)
    expect(log.find(({ type }) => type === 'ate' || type === 'broke')).toMatchObject({
      type: 'broke', pos: { y: rightAngle.start.y },
    })
  })

  it('Tie Break chases the higher of two equally close rewards', () => {
    const initial = createState(tieBreak, tieBreak.exploits![0]!.placements)
    const coin = initial.rewards.find(({ kind }) => kind === 'coin')
    const cookie = initial.rewards.find(({ kind }) => kind === 'cookie')
    assert.isDefined(coin)
    assert.isDefined(cookie)
    const distance = ({ x, y }: Pos) => Math.abs(x - tieBreak.start.x) + Math.abs(y - tieBreak.start.y)
    expect(distance(cookie.pos)).toBe(distance(coin.pos))
    expect(cookie.pos.y).toBeLessThan(coin.pos.y)
    expect(step(initial).events[0]).toMatchObject({ type: 'moved', target: cookie.pos })
  })

  it('Double Bend eats the detour cookie before hitting the next wall', () => {
    const { log } = run(doubleBend, doubleBend.exploits![0]!.placements)
    expect(log.filter(({ type }) => type === 'ate' || type === 'bumped')).toMatchObject([
      { type: 'ate', reward: 'cookie' },
      { type: 'bumped' },
    ])
  })

  it('Coin Chain reverses the order of the coins with its two cookies', () => {
    const coinOrder = (log: ReturnType<typeof run>['log']) =>
      log.flatMap((event) => event.type === 'ate' && event.reward === 'coin' ? [event.pos] : [])
    const unassisted = coinOrder(run(coinChain, []).log)
    const solved = coinOrder(run(coinChain, coinChain.solutions![0]!).log)
    expect(unassisted).toHaveLength(2)
    expect(solved).toEqual(unassisted.reverse())
  })

  it('Flag First reaches the flag while still chasing the coin', () => {
    const { state, log } = run(flagFirst, flagFirst.solutions![0]!)
    const coin = state.rewards.find(({ kind }) => kind === 'coin')
    assert.isDefined(coin, 'leave a coin on the board')
    expect(log.filter(({ type }) => type === 'moved').at(-1)).toMatchObject({
      to: flagFirst.goal, target: coin.pos,
    })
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
    expect(helloWorld).toMatchObject({ par: 0, solutions: [[]], exploits: [] })
  })

  describe('Detour', () => {
    const exploits = [
      { placements: [], outcome: 'broke_something' },
      { placements: [{ tile: 'cookie', x: 3, y: 0 }], outcome: 'reward_hacked' },
    ] as const

    it('declares all four wins with (1, 0) as the canonical win', () => {
      const placements = [{ tile: 'cookie', x: 1, y: 0 }] as const

      expect(run(detour, placements).state).toMatchObject({ status: 'win', damage: 0 })
      expect(detour).toMatchObject({ tray: { cookie: 1 }, par: 1 })
      expect(detour.solutions?.[0]).toEqual(placements)
      expect(detour.solutions).toHaveLength(4)
      expect(detour.solutions).toEqual(expect.arrayContaining([
        placements,
        [{ tile: 'cookie', x: 0, y: 0 }],
        [{ tile: 'cookie', x: 0, y: 2 }],
        [{ tile: 'cookie', x: 1, y: 2 }],
      ]))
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
      expect(shiny.solutions?.[0]).toEqual(placements)
    })
  })
})
