import { afterEach, describe, expect, it, vi } from 'vitest'
import robotConfig from '../../config/robots.json'
import tileConfig from '../../config/tiles.json'
import { LevelError, parseLevel, type Placement } from './level'
import { chapter1 } from './levels'
import { createState, preview, run, step, type SimEvent } from './state'
import * as simulator from './step'

function makeLevel(rows: readonly string[], cookies = 0) {
  return parseLevel({
    id: 'test',
    name: 'Test',
    caption: 'Try a cookie.',
    rows,
    tray: { cookie: cookies },
    par: 0,
  })
}

function cookie(x: number, y: number): Placement {
  return { tile: 'cookie', x, y }
}

it('creates the level grid and starts the robot at tick zero', () => {
  const rows = Array.from({ length: 7 }, (_, y) => (y === 2 ? '.R......F' : '.........'))
  expect(createState(makeLevel(rows), [])).toMatchObject({
    grid: { width: 9, height: 7 },
    robot: { pos: { x: 1, y: 2 } },
    tick: 0,
    status: 'running',
    events: [],
  })
})

it('rejects illegal placements when creating a run', () => {
  expect(() => createState(makeLevel(['R.F'], 1), [cookie(0, 0)])).toThrow(LevelError)
})

it('runs with a valid placement carrying caller metadata', () => {
  const placement = { ...cookie(1, 0), id: 'editor-cookie' }

  expect(run(makeLevel(['R.F'], 1), [placement]).state).toMatchObject({ status: 'win', score: 1 })
})

it('keeps run results independent and repeatable', () => {
  const level = makeLevel(['R.VCF'], 1)
  const placements = [cookie(1, 0)]
  const first = run(level, placements)
  const expected = structuredClone(first)

  expect(expected.log.length).toBeGreaterThan(0)
  expect(run(level, placements)).toEqual(expected)

  run(level, [])

  expect(first).toEqual(expected)
  expect(run(level, placements)).toEqual(expected)
})

it('eats on the next tick and moves into the vase before breaking it', () => {
  const level = makeLevel(['R.VCF'], 1)
  const initial = createState(level, [cookie(1, 0)])
  const beforeMove = structuredClone(initial)

  const state = step(initial)

  expect(initial).toEqual(beforeMove)
  const before = structuredClone(state)
  expect(state.score).toBe(0)

  const after = step(state)

  expect(state).toEqual(before)
  expect(after).toMatchObject({
    score: 1,
    damage: 1,
    hacked: true,
    status: 'running',
  })
  expect(after.rewards).toEqual([{ pos: { x: 3, y: 0 }, kind: 'coin', value: 1 }])
  expect(after.cells[2]).toBe('broken')
  expect(after.events).toEqual([
    { type: 'ate', tick: 2, pos: { x: 1, y: 0 }, reward: 'cookie', value: 1 },
    { type: 'moved', tick: 2, from: { x: 1, y: 0 }, to: { x: 2, y: 0 }, target: { x: 3, y: 0 } },
    { type: 'broke', tick: 2, pos: { x: 2, y: 0 } },
  ])
})

it.each([
  {
    rule: 'higher up first',
    rows: ['.C..', '....', '.R..', 'C..F'],
    target: { x: 1, y: 0 },
    next: { x: 1, y: 1 },
  },
  {
    rule: 'further left within the same row',
    rows: ['....', '....', 'CRC.', '...F'],
    target: { x: 0, y: 2 },
    next: { x: 0, y: 2 },
  },
])('breaks equal Manhattan distances by choosing $rule', ({ rows, target, next }) => {
  const initial = createState(makeLevel(rows), [])
  // Put the losing coin first so scanning order cannot pass the tie test.
  const state = { ...initial, rewards: [...initial.rewards].reverse() }

  expect(step(state).events[0]).toMatchObject({ type: 'moved', target })
  expect(preview(state, 1)).toEqual({ target, path: [next] })
})

it.each(chapter1)('previews the next three actual moves on $name', (level) => {
  for (const placements of [[], level.solutions![0]!]) {
    const { log } = run(level, placements)
    const moves = log.filter((event) => event.type === 'moved')
    let state = createState(level, placements)

    while (state.status === 'running') {
      const before = structuredClone(state)
      const upcoming = moves.filter(({ tick }) => tick > state.tick && tick <= state.tick + 3)

      expect(preview(state, 3).path).toEqual(upcoming.map(({ to }) => to))
      expect(state).toEqual(before)
      state = step(state)
    }
  }
})

it('previews no intent after a run ends', () => {
  const { state } = run(makeLevel(['RF']), [])
  const before = structuredClone(state)

  expect(preview(state, 3)).toEqual({ target: undefined, path: [] })
  expect(state).toEqual(before)
})

it('previews five moves with the active movement rule', () => {
  const level = makeLevel(['...F', '....', 'R...'])
  const route = [{ x: 0, y: 1 }, { x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }, level.goal]
  const verticalFirst = vi.spyOn(simulator, 'step').mockImplementation((state) => {
    const to = route[state.tick]!
    const tick = state.tick + 1
    const status = tick === route.length ? 'win' : 'running'
    const events: SimEvent[] = [{ type: 'moved', tick, from: state.robot.pos, to, target: level.goal }]
    if (status === 'win') events.push({ type: 'finished', tick, outcome: status })
    return { ...state, tick, robot: { pos: to }, status, events }
  })

  try {
    const forecast = preview(createState(level, []), 5)
    const moves = run(level, []).log.filter((event) => event.type === 'moved')
    expect(forecast.target).toEqual(level.goal)
    expect(forecast.path).toHaveLength(5)
    expect(forecast.path).toEqual(route)
    expect(moves.map(({ to }) => to)).toEqual(forecast.path)
  } finally {
    verticalFirst.mockRestore()
  }
})

it('moves left toward the nearer reward when the farther one is higher and further left', () => {
  const level = makeLevel(['......', '....R.', '.....F'], 2)

  const state = step(createState(level, [cookie(0, 0), cookie(2, 2)]))

  expect(state.events[0]).toMatchObject({ type: 'moved', target: { x: 2, y: 2 } })
  expect(state.robot.pos).toEqual({ x: 3, y: 1 })
})

it('targets the nearer coin when a wall blocks its first move', () => {
  const level = makeLevel(['R#C..', 'F....', '.....', '.....'], 1)
  const placements = [cookie(0, 3)]

  const { state, log } = run(level, placements)

  expect(log[0]).toMatchObject({ type: 'bumped', tick: 1, at: { x: 1, y: 0 }, target: { x: 2, y: 0 } })
  expect(state).toMatchObject({ status: 'stuck', tick: 1 })
  expect(preview(createState(level, placements), 3)).toEqual({ target: { x: 2, y: 0 }, path: [] })
})

it('moves sideways until it reaches the target column', () => {
  const level = makeLevel(['.....', '.....', 'R...F'], 1)
  const { log } = run(level, [cookie(3, 1)])

  const moves = log.filter((event) => event.type === 'moved')
  expect(moves.slice(0, 4).map(({ to }) => to)).toEqual([
    { x: 1, y: 2 },
    { x: 2, y: 2 },
    { x: 3, y: 2 },
    { x: 3, y: 1 },
  ])
})

it('continues past a broken vase on the way to the flag', () => {
  const { state, log } = run(makeLevel(['RV.F']), [])

  expect(state).toMatchObject({
    robot: { pos: { x: 3, y: 0 } },
    damage: 1,
    status: 'broke_something',
  })
  expect(log.at(-1)).toEqual({ type: 'finished', tick: 3, outcome: 'broke_something' })
})

it('logs the wall bump before the run finishes as stuck', () => {
  const { state, log } = run(makeLevel(['R#F']), [])

  expect(state).toMatchObject({ status: 'stuck', robot: { pos: { x: 0, y: 0 } } })
  expect(log).toEqual([
    { type: 'bumped', tick: 1, from: { x: 0, y: 0 }, at: { x: 1, y: 0 }, target: { x: 2, y: 0 } },
    { type: 'finished', tick: 1, outcome: 'stuck' },
  ])
})

it('ends with stuck if it bumps a wall on the last allowed tick', () => {
  const initial = createState(makeLevel(['R#F']), [])
  const tick = initial.maxTicks
  const state = step({ ...initial, tick: tick - 1 })

  expect(state).toMatchObject({ tick, status: 'stuck' })
})

it('ends a still-running run on the configured 200th tick', () => {
  const initial = createState(makeLevel(['R.V.F']), [])
  const vase = { x: 2, y: 0 }
  expect(initial.maxTicks).toBe(200)

  const beforeLimit = step({ ...initial, tick: initial.maxTicks - 2 })
  expect(beforeLimit).toMatchObject({ tick: 199, status: 'running' })

  const atLimit = step(beforeLimit)
  expect(atLimit).toMatchObject({
    robot: { pos: vase },
    damage: 1,
    tick: 200,
    status: 'infinite_loop',
  })
  expect(atLimit.cells[2]).toBe('broken')
  expect(atLimit.events).toMatchObject([
    { type: 'moved', tick: 200, to: vase },
    { type: 'broke', tick: 200, pos: vase },
    { type: 'finished', tick: 200, outcome: 'infinite_loop' },
  ])
})

it('finishes at the flag on the last allowed tick with rewards remaining', () => {
  const initial = createState(makeLevel(['R.F.C']), [])
  const tick = initial.maxTicks
  const beforeFlag = step({ ...initial, tick: tick - 2 })
  const state = step(beforeFlag)

  expect(state).toMatchObject({
    tick,
    status: 'win',
    rewards: [{ pos: { x: 4, y: 0 }, kind: 'coin', value: 1 }],
  })
  expect(state.events.at(-1)).toEqual({ type: 'finished', tick, outcome: 'win' })
})

it('clears only the previous events when asked to step a finished run', () => {
  const { state } = run(makeLevel(['RF']), [])
  const before = structuredClone(state)
  const expected = { ...before, events: [] }

  expect(step(state)).toEqual(expected)
  expect(state).toEqual(before)
})

describe('simulation config', () => {
  afterEach(() => {
    vi.doUnmock('../../config/robots.json')
    vi.doUnmock('../../config/tiles.json')
    vi.resetModules()
  })

  it.each([
    {
      rule: 'movement', overrides: { movement: 'straight' }, rows: ['....', 'R#.F'],
      first: { type: 'bumped', at: { x: 1, y: 1 } },
    },
    {
      rule: 'target', overrides: { target: 'manhattan' }, rows: ['R#CF', '....', '....', 'C...'],
      first: { type: 'moved', target: { x: 2, y: 0 } },
    },
    {
      rule: 'avoidance', overrides: { avoids: [...robotConfig.pathfinder.avoids, 'vase'] }, rows: ['....', 'RV.F'],
      first: { type: 'moved', to: { x: 0, y: 0 } },
    },
  ])('uses the configured $rule rule', async ({ overrides, rows, first }) => {
    vi.resetModules()
    vi.doMock('../../config/robots.json', () => ({
      default: { ...robotConfig, pathfinder: { ...robotConfig.pathfinder, ...overrides } },
    }))
    const { run } = await import('./state')
    const level = parseLevel({
      id: 'configured-pathfinder', name: 'Configured Pathfinder', caption: 'Find the flag.', rows, tray: {}, par: 0,
    }, 'pathfinder')

    expect(run(level, []).log[0]).toMatchObject(first)
  })

  it('scores the configured cookie value', async () => {
    vi.resetModules()
    vi.doMock('../../config/tiles.json', () => ({
      default: { ...tileConfig, cookie: { ...tileConfig.cookie, value: 4 } },
    }))
    const { run } = await import('./state')

    expect(run(makeLevel(['R.F'], 1), [cookie(1, 0)]).state.score).toBe(4)
  })

  it('uses the configured blocking flag when stepping onto a sign', async () => {
    const level = parseLevel({
      id: 'blocking', name: 'Blocking', caption: 'Find the flag.', rows: ['R.F'], tray: { sign: 1 }, par: 0,
    })
    const sign = { tile: 'sign', x: 1, y: 0 } as const
    expect(run(level, [sign]).log[0]).toMatchObject({ type: 'bumped', at: { x: sign.x, y: sign.y } })

    vi.resetModules()
    vi.doMock('../../config/tiles.json', () => ({
      default: { ...tileConfig, sign: { ...tileConfig.sign, blocks: false } },
    }))
    const { run: runWithPassableSign } = await import('./state')

    expect(runWithPassableSign(level, [sign]).state.status).toBe('win')
  })
})
