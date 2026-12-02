import { cellIndex, type Pos } from './model'
import type { Reward, SimEvent, SimState } from './state'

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
    events.push({ type: 'bumped', tick, from, at: to, target })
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
