import { cellIndex, type Pos } from './model'
import { pathDistances, shortestStep } from './path'
import type { Reward, SimEvent, SimState } from './state'
import { tiles } from './tiles'

function nearestReward(rewards: readonly Reward[], distance: (pos: Pos) => number | undefined): Reward | undefined {
  let nearest: Reward | undefined
  let shortest = Infinity
  for (const candidate of rewards) {
    const length = distance(candidate.pos)
    if (length === undefined) continue
    const order = nearest === undefined ? -1
      : length - shortest || candidate.pos.y - nearest.pos.y || candidate.pos.x - nearest.pos.x
    if (order < 0) {
      nearest = candidate
      shortest = length
    }
  }
  return nearest
}

function straightStep(from: Pos, target: Pos): Pos {
  const dx = Math.sign(target.x - from.x)
  return { x: from.x + dx, y: dx === 0 ? from.y + Math.sign(target.y - from.y) : from.y }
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

  const distance = state.robotRules.target === 'path'
    ? pathDistances(state, from)
    : (pos: Pos) => Math.abs(pos.x - from.x) + Math.abs(pos.y - from.y)
  const targetReward = nearestReward(rewards, distance)
  const target = targetReward?.pos ?? state.goal
  const to = state.robotRules.movement === 'bfs' ? shortestStep(state, from, target) : straightStep(from, target)
  if (to === undefined) {
    events.push({ type: 'finished', tick, outcome: 'stuck' })
    return { ...state, rewards, score, tick, status: 'stuck', events }
  }

  const index = cellIndex(to, state.grid.width)
  const cell = state.cells[index]!
  let cells = state.cells
  let robot = state.robot
  let damage = state.damage
  let hacked = state.hacked
  let status: SimState['status'] = 'running'

  if (tiles[cell].blocks) {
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
