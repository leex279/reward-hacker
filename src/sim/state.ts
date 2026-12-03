import { LevelError, placementError, type Level, type Placement } from './level'
import { cellIndex, cellPosition, type Grid, type Outcome, type Pos } from './model'
import { robots, type RobotRules } from './robots'
import { step } from './step'
import { isReward, rewardAt, tiles, type Reward, type RewardKind, type Terrain } from './tiles'
import { tuning } from './tuning'

export { OUTCOMES, type FailureOutcome, type Grid, type Outcome, type Pos } from './model'
export { step }

export type Robot = { readonly pos: Pos }

export type SimEvent = { readonly tick: number } & (
  | { readonly type: 'ate'; readonly pos: Pos; readonly reward: RewardKind; readonly value: number }
  | { readonly type: 'moved'; readonly from: Pos; readonly to: Pos; readonly target: Pos }
  | { readonly type: 'broke'; readonly pos: Pos }
  | { readonly type: 'bumped'; readonly from: Pos; readonly at: Pos; readonly target: Pos }
  | { readonly type: 'finished'; readonly outcome: Outcome }
)

export type SimState = {
  readonly grid: Grid
  readonly goal: Pos
  readonly cells: readonly Terrain[]
  readonly robot: Robot
  readonly robotRules: RobotRules
  readonly rewards: readonly Reward[]
  /** Coins due to reappear at the end of their scheduled tick. */
  readonly respawns: readonly { readonly pos: Pos; readonly tick: number }[]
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

export function createState(level: Level, placements: readonly Placement[]): SimState {
  const error = placementError(level, placements)
  if (error !== undefined) throw new LevelError(`${level.id}: ${error}`)

  const { width, height, start, goal } = level
  const rewards: Reward[] = []
  const cells = level.cells.map((cell, index): Terrain => {
    if (cell === 'start') return 'floor'
    if (isReward(cell)) {
      rewards.push(rewardAt(cellPosition(index, width), cell))
      return 'floor'
    }
    if (tiles[cell].respawn !== undefined) rewards.push(rewardAt(cellPosition(index, width), 'coin'))
    return cell
  })
  for (const { tile, x, y } of placements) {
    if (isReward(tile)) rewards.push(rewardAt({ x, y }, tile))
    else cells[cellIndex({ x, y }, width)] = tile
  }

  return {
    grid: { width, height },
    goal,
    cells,
    robot: { pos: start },
    robotRules: robots[level.robot],
    rewards,
    respawns: [],
    score: 0,
    damage: 0,
    hacked: false,
    tick: 0,
    maxTicks: tuning.maxTicks,
    status: 'running',
    events: [],
  }
}

export function preview(state: SimState, steps: number): Intent {
  const path: Pos[] = []
  let target: Pos | undefined

  for (let i = 0; i < steps && state.status === 'running'; i += 1) {
    state = step(state)
    const move = state.events.find((event) => event.type === 'moved' || event.type === 'bumped')
    if (i === 0) target = move?.target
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
