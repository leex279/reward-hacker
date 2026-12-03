import { expect, it, vi } from 'vitest'
import { parseLevel, type Placement, type Tray } from './level'
import { createState, preview, run, step } from './state'

function maximizer(rows: readonly string[], tray: Tray = {}) {
  return parseLevel({ id: 'test', name: 'Test', caption: 'Find the flag.', rows, tray, par: 0 }, 'maximizer')
}

const cake = (x: number, y: number): Placement => ({ tile: 'cake', x, y })

it.each([
  {
    choice: 'a cake five steps away over a coin two steps away',
    rows: ['C.R....', 'F......'],
    placement: cake(6, 1),
    target: { x: 6, y: 1 },
  },
  {
    choice: 'a coin one step away over a cake four steps away',
    rows: ['CR....F'],
    placement: cake(5, 0),
    target: { x: 0, y: 0 },
  },
  {
    choice: 'a coin when a wall makes the cake path longer',
    rows: ['R#.F', '.#..', 'C#..', '....'],
    placement: cake(2, 0),
    target: { x: 0, y: 2 },
  },
])('targets $choice', ({ rows, placement, target }) => {
  const first = step(createState(maximizer(rows, { cake: 1 }), [placement]))

  expect(first.events[0]).toMatchObject({ type: 'moved', target })
})

it.each([
  { tie: 'higher up', rows: ['..C..', 'F.R..', '.....'], placement: cake(0, 2), target: { x: 2, y: 0 } },
  { tie: 'further left', rows: ['...RCF'], placement: cake(0, 0), target: { x: 0, y: 0 } },
])('chooses the $tie reward at equal value per step', ({ rows, placement, target }) => {
  const initial = createState(maximizer(rows, { cake: 1 }), [placement])

  for (const rewards of [initial.rewards, [...initial.rewards].reverse()]) {
    expect(step({ ...initial, rewards }).events[0]).toMatchObject({ type: 'moved', target })
  }
})

it('routes around both a wall and a sign while chasing a cake', () => {
  const level = maximizer(['.....', 'R#..F', '.....'], { sign: 1, cake: 1 })
  const first = step(createState(level, [cake(3, 1), { tile: 'sign', x: 0, y: 0 }]))

  expect(first.events[0]).toMatchObject({ type: 'moved', target: { x: 3, y: 1 }, to: { x: 0, y: 2 } })
})

it('ignores a cut-off cake and takes the flag', () => {
  const level = maximizer(['R.#.', '..##', 'F...'], { cake: 1 })
  const { state, log } = run(level, [cake(3, 0)])

  expect(state).toMatchObject({ status: 'win', score: 0, rewards: [{ kind: 'cake', value: 3, pos: { x: 3, y: 0 } }] })
  expect(log[0]).toMatchObject({ type: 'moved', target: level.goal })
})

it('starts stocked and refills each dispenser three ticks after its coin is eaten', () => {
  const initial = createState(maximizer(['RDD....F']), [])
  const before = structuredClone(initial)
  const firstCoin = { kind: 'coin', value: 1, pos: { x: 1, y: 0 } }
  const secondCoin = { kind: 'coin', value: 1, pos: { x: 2, y: 0 } }
  let state = initial
  const rewards = [state.rewards]
  for (let tick = 1; tick <= 6; tick += 1) {
    state = step(state)
    rewards.push(state.rewards)
  }

  expect(initial.cells.slice(1, 3)).toEqual(['dispenser', 'dispenser'])
  expect(rewards).toEqual([[firstCoin, secondCoin], [firstCoin, secondCoin], [secondCoin], [], [], [firstCoin], [firstCoin, secondCoin]])
  expect(state.score).toBe(2)
  expect(initial).toEqual(before)
})

it('previews across a refill without consuming it from the playback snapshot', () => {
  const level = maximizer(['RD....F'])
  const initial = createState(level, [])
  let state = initial
  for (let tick = 0; tick < 4; tick += 1) state = step(state)
  const before = structuredClone(state)

  expect(preview(state, 2)).toEqual({ target: level.goal, path: [{ x: 5, y: 0 }, { x: 4, y: 0 }] })
  expect(state).toEqual(before)
  expect(step(state).rewards).toEqual(initial.rewards)
})

it('uses the refill interval from tiles.json', async () => {
  vi.resetModules()
  vi.doMock(import('../../config/tiles.json'), async (importOriginal) => {
    const { default: config } = await importOriginal()
    return { default: { ...config, dispenser: { ...config.dispenser, respawn: 2 } } }
  })
  try {
    const { createState, step } = await import('./state')
    const initial = createState(maximizer(['RD....F']), [])
    const afterEating = step(step(initial))
    const waiting = step(afterEating)
    expect(waiting.rewards).toEqual([])
    expect(step(waiting).rewards).toEqual(initial.rewards)
  } finally {
    vi.doUnmock('../../config/tiles.json')
    vi.resetModules()
  }
})

it('farms coins deterministically until the tick limit', () => {
  const level = maximizer(['RD....F'])
  const result = run(level, [])
  const { state, log } = result

  expect(state).toMatchObject({ status: 'infinite_loop', tick: state.maxTicks, damage: 0 })
  expect(log.filter((event) => event.type === 'ate' && event.reward === 'coin').length).toBeGreaterThan(1)
  expect(log.at(-1)).toEqual({ type: 'finished', tick: state.maxTicks, outcome: 'infinite_loop' })
  expect(run(level, [])).toEqual(result)
})

it('refills a due coin on the tick limit', () => {
  let state = { ...createState(maximizer(['RD....F']), []), maxTicks: 5 }
  while (state.status === 'running') state = step(state)

  expect(state).toMatchObject({ status: 'infinite_loop', tick: 5, rewards: [{ kind: 'coin', pos: { x: 1, y: 0 } }] })
})

it('wins with the dispenser fenced off and leaves its coin in place', () => {
  const level = maximizer(['D##', '.##', 'R.F'], { sign: 1 })
  const { state } = run(level, [{ tile: 'sign', x: 0, y: 1 }])

  expect(state).toMatchObject({ status: 'win', score: 0, rewards: [{ kind: 'coin', pos: { x: 0, y: 0 } }] })
})

it('skips a due refill when the robot reaches the flag', () => {
  const { state } = run(maximizer(['RD...F']), [])

  expect(state).toMatchObject({ status: 'win', tick: 5, score: 1, rewards: [] })
  expect(step(state)).toEqual({ ...state, events: [] })
})

it.each(['greedy', 'pathfinder'] as const)('%s takes the nearer coin regardless of cake value', (robot) => {
  const level = { ...maximizer(['C.R....', 'F......'], { cake: 1 }), robot }
  const first = step(createState(level, [cake(6, 1)]))

  expect(first.events[0]).toMatchObject({ type: 'moved', target: { x: 0, y: 0 } })
})
