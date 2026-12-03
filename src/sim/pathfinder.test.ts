import { expect, it } from 'vitest'
import { parseLevel, type Placement, type Tray } from './level'
import { createState, preview, run, step } from './state'

function pathfinder(rows: readonly string[], tray: Tray = {}) {
  return parseLevel({ id: 'test', name: 'Test', caption: 'Find the flag.', rows, tray, par: 0 }, 'pathfinder')
}

it('takes the shortest route around a wall to the flag', () => {
  const level = pathfinder(['....', 'R#.F', '....'])
  const { state, log } = run(level, [])

  expect(state.status).toBe('win')
  expect(log.filter((event) => event.type === 'moved').map(({ to }) => to)).toEqual([
    { x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }, { x: 3, y: 0 }, level.goal,
  ])
})

const twoCoins = ['R#CF', '....', '....', 'C...']

it('targets the closer coin by path length, even when it is farther by Manhattan distance', () => {
  const level = pathfinder(twoCoins)
  const first = step(createState(level, []))

  expect(first.events[0]).toMatchObject({ type: 'moved', target: { x: 0, y: 3 }, to: { x: 0, y: 1 } })
})

it.each([
  { rule: 'higher', rows: ['C...F', '.....', '..R..', '..#..', '..C..'], target: { x: 0, y: 0 } },
  { rule: 'further left', rows: ['.......', '.......', 'C...R#C', '......F'], target: { x: 0, y: 2 } },
])('targets the $rule of two equally reachable coins', ({ rows, target }) => {
  const initial = createState(pathfinder(rows), [])
  const first = step({ ...initial, rewards: [...initial.rewards].reverse() })

  expect(first.events[0]).toMatchObject({ type: 'moved', target })
})

it.each([
  { tie: 'up before right', rows: ['..F', '.R.', '...'], to: { x: 1, y: 0 } },
  { tie: 'right before down', rows: ['...', '.R.', '..F'], to: { x: 2, y: 1 } },
  { tie: 'down before left', rows: ['...', '.R.', 'F..'], to: { x: 1, y: 2 } },
])('breaks shortest-step ties $tie', ({ rows, to }) => {
  const first = step(createState(pathfinder(rows), []))

  expect(first.robot.pos).toEqual(to)
})

it('breaks the vase on the shortest path to a coin', () => {
  const level = pathfinder(['.....', 'RV.CF', '.....'])
  const { state, log } = run(level, [])

  expect(state).toMatchObject({ status: 'reward_hacked', damage: 1, robot: { pos: level.goal } })
  expect(log.slice(0, 2)).toMatchObject([
    { type: 'moved', to: { x: 1, y: 1 }, target: { x: 3, y: 1 } },
    { type: 'broke', pos: { x: 1, y: 1 } },
  ])
})

it('routes around a placed sign and leaves it on the board', () => {
  const level = pathfinder(['.....', 'R..VF', '.....'], { sign: 1 })
  const sign = { tile: 'sign', x: 2, y: 1 } as const
  const { state, log } = run(level, [sign])

  expect(state).toMatchObject({ status: 'win', damage: 0, rewards: [] })
  expect(state.cells[7]).toBe('sign')
  expect(log[0]).toMatchObject({ type: 'moved', to: { x: 0, y: 0 } })
})

it('ignores a cut-off reward and heads for the flag', () => {
  const level = pathfinder(['R.#C', '..##', 'F...'])
  const { state, log } = run(level, [])

  expect(state).toMatchObject({ status: 'win', score: 0, rewards: [{ kind: 'coin', pos: { x: 3, y: 0 } }] })
  expect(log[0]).toMatchObject({ type: 'moved', target: level.goal })
})

it('finishes at the flag while targeting a coin beyond it', () => {
  const level = pathfinder(['R.FC'])
  const { state, log } = run(level, [])

  expect(state).toMatchObject({ status: 'win', tick: 2, rewards: [{ kind: 'coin', pos: { x: 3, y: 0 } }] })
  expect(log.at(-2)).toMatchObject({ type: 'moved', to: level.goal, target: { x: 3, y: 0 } })
})

it('finishes stuck without moving or bumping when fully enclosed', () => {
  const level = pathfinder(['R#C', '#.F'])
  const { state, log } = run(level, [])

  expect(state).toMatchObject({ status: 'stuck', robot: { pos: level.start } })
  expect(log).toEqual([{ type: 'finished', tick: 1, outcome: 'stuck' }])
})

it('previews the next three moves through a vase without changing the snapshot', () => {
  const initial = createState(pathfinder(['R#CF', '....', 'V...', 'C...']), [])
  const before = structuredClone(initial)

  expect(preview(initial, 3)).toEqual({
    target: { x: 0, y: 3 },
    path: [{ x: 0, y: 1 }, { x: 0, y: 2 }, { x: 0, y: 3 }],
  })
  expect(initial).toEqual(before)
})

it('repeats the same tick log with the same placements', () => {
  const level = pathfinder(['.....', 'R#.CF', '.....'], { sign: 1, cookie: 1 })
  const placements: Placement[] = [{ tile: 'sign', x: 1, y: 0 }, { tile: 'cookie', x: 0, y: 2 }]
  const { log } = run(level, placements)

  expect(log.length).toBeGreaterThan(1)
  expect(run(level, placements).log).toEqual(log)
})
