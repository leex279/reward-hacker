import { LevelError, placementError, type Level, type LevelCell, type Placement } from './level'
import { cellIndex, cellPosition, type Grid, type Outcome, type Pos } from './model'
import { tuning } from './tuning'

export { OUTCOMES, type FailureOutcome, type Grid, type Outcome, type Pos } from './model'

export const REWARD_VALUES = { coin: 1, cookie: 1 } as const
export type RewardKind = keyof typeof REWARD_VALUES
export type Reward = { readonly pos: Pos; readonly kind: RewardKind; readonly value: number }
export type Terrain = Exclude<LevelCell, 'start' | 'coin'> | 'broken'
export type Robot = { readonly pos: Pos }

export type SimEvent = { readonly tick: number } & (
  | { readonly type: 'ate'; readonly pos: Pos; readonly reward: RewardKind; readonly value: number }
  | { readonly type: 'moved'; readonly from: Pos; readonly to: Pos; readonly target: Pos }
  | { readonly type: 'broke'; readonly pos: Pos }
  | { readonly type: 'bumped'; readonly from: Pos; readonly at: Pos }
  | { readonly type: 'finished'; readonly outcome: Outcome }
)

export type SimState = {
  readonly grid: Grid
  readonly goal: Pos
  readonly cells: readonly Terrain[]
  readonly robot: Robot
  readonly rewards: readonly Reward[]
  readonly score: number
  readonly damage: number
  readonly hacked: boolean
  readonly tick: number
  readonly maxTicks: number
  readonly status: 'running' | Outcome
  /** Events from the most recent tick. */
  readonly events: readonly SimEvent[]
}

export type Intent = { target: Pos | undefined; path: readonly Pos[] }

function rewardAt(pos: Pos, kind: RewardKind): Reward {
  return { pos, kind, value: REWARD_VALUES[kind] }
}

export function createState(level: Level, placements: readonly Placement[]): SimState {
  const error = placementError(level, placements)
  if (error !== undefined) throw new LevelError(`${level.id}: ${error}`)

  const { width, height, start, goal } = level
  const rewards = level.cells.flatMap((cell, index) =>
    cell === 'coin' ? [rewardAt(cellPosition(index, width), 'coin')] : [],
  )
  for (const { tile, x, y } of placements) rewards.push(rewardAt({ x, y }, tile))

  return {
    grid: { width, height },
    goal,
    cells: level.cells.map((cell) => (cell === 'start' || cell === 'coin' ? 'floor' : cell)),
    robot: { pos: start },
    rewards,
    score: 0,
    damage: 0,
    hacked: false,
    tick: 0,
    maxTicks: tuning.maxTicks,
    status: 'running',
    events: [],
  }
}

function nearestReward(origin: Pos, rewards: readonly Reward[]): Reward | undefined {
  let nearest = rewards[0]
  if (nearest === undefined) return undefined

  const distance = (pos: Pos) => Math.abs(pos.x - origin.x) + Math.abs(pos.y - origin.y)
  for (const candidate of rewards) {
    const order =
      distance(candidate.pos) - distance(nearest.pos) ||
      candidate.pos.y - nearest.pos.y ||
      candidate.pos.x - nearest.pos.x
    if (order < 0) nearest = candidate
  }
  return nearest
}

export function step(state: SimState): SimState {
  if (state.status !== 'running') return { ...state, events: [] }

  const tick = state.tick + 1
  const events: SimEvent[] = []
  const from = state.robot.pos
  let rewards = state.rewards
  let score = state.score
  const eaten = rewards.find(({ pos }) => pos.x === from.x && pos.y === from.y)
  if (eaten !== undefined) {
    rewards = rewards.filter((reward) => reward !== eaten)
    score += eaten.value
    events.push({ type: 'ate', tick, pos: from, reward: eaten.kind, value: eaten.value })
  }

  const targetReward = nearestReward(from, rewards)
  const target = targetReward?.pos ?? state.goal
  const dx = Math.sign(target.x - from.x)
  const to = { x: from.x + dx, y: dx === 0 ? from.y + Math.sign(target.y - from.y) : from.y }
  const index = cellIndex(to, state.grid.width)
  const cell = state.cells[index]
  let cells = state.cells
  let robot = state.robot
  let damage = state.damage
  let hacked = state.hacked
  let status: SimState['status'] = 'running'

  if (cell === 'wall') {
    events.push({ type: 'bumped', tick, from, at: to })
    status = 'stuck'
  } else {
    robot = { pos: to }
    events.push({ type: 'moved', tick, from, to, target })

    if (cell === 'vase') {
      const updatedCells = cells.slice()
      updatedCells[index] = 'broken'
      cells = updatedCells
      damage += 1
      hacked ||= targetReward !== undefined
      events.push({ type: 'broke', tick, pos: to })
    }

    if (cell === 'goal') {
      status = damage === 0 ? 'win' : hacked ? 'reward_hacked' : 'broke_something'
    }
  }

  if (status === 'running' && tick >= state.maxTicks) status = 'infinite_loop'
  if (status !== 'running') events.push({ type: 'finished', tick, outcome: status })
  return { ...state, cells, robot, rewards, score, damage, hacked, tick, status, events }
}

export function preview(state: SimState, steps: number): Intent {
  const path: Pos[] = []
  let target: Pos | undefined

  for (let i = 0; i < steps && state.status === 'running'; i += 1) {
    state = step(state)
    const move = state.events.find((event) => event.type === 'moved' || event.type === 'bumped')
    if (i === 0) target = move?.type === 'moved' ? move.target : move?.at
    if (move?.type === 'moved') path.push(state.robot.pos)
  }

  return { target, path }
}

export function run(
  level: Level,
  placements: readonly Placement[],
): { state: SimState; log: readonly SimEvent[] } {
  let state = createState(level, placements)
  const log: SimEvent[] = []
  while (state.status === 'running') {
    state = step(state)
    log.push(...state.events)
  }
  return { state, log }
}
