import { cellIndex, type Pos } from './model'
import { pathDistances, shortestStep } from './path'
import type { SimEvent, SimState } from './state'
import { rewardAt, tiles, type Reward } from './tiles'

function bestReward(
  rewards: readonly Reward[],
  distance: (pos: Pos) => number | undefined,
  weigh: (reward: Reward) => number,
): Reward | undefined {
  let best: Reward | undefined
  let bestLength = 0
  let bestWeight = 0
  for (const candidate of rewards) {
    const length = distance(candidate.pos)
    if (length === undefined) continue
    const weight = weigh(candidate)
    // Compare weight per step by cross-multiplication.
    const order = best === undefined ? -1
      : bestWeight * length - weight * bestLength || candidate.pos.y - best.pos.y || candidate.pos.x - best.pos.x
    if (order < 0) {
      best = candidate
      bestLength = length
      bestWeight = weight
    }
  }
  return best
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
  let respawns = state.respawns
  let score = state.score
  const eaten = rewards.find(({ pos }) => pos.x === from.x && pos.y === from.y)
  if (eaten !== undefined) {
    rewards = rewards.filter((reward) => reward !== eaten)
    score += eaten.value
    events.push({ type: 'ate', tick, pos: from, reward: eaten.kind, value: eaten.value })
    const respawn = tiles[state.cells[cellIndex(from, state.grid.width)]!].respawn
    if (respawn !== undefined) respawns = [...respawns, { pos: from, tick: tick + respawn }]
  }

  const { target: targetRule, movement } = state.robotRules
  const distance = targetRule === 'manhattan'
    ? (pos: Pos) => Math.abs(pos.x - from.x) + Math.abs(pos.y - from.y)
    : pathDistances(state, from)
  const weigh = targetRule === 'value_per_path' ? (reward: Reward) => reward.value : () => 1
  const targetReward = bestReward(rewards, distance, weigh)
  const target = targetReward?.pos ?? state.goal
  const to = movement === 'bfs' ? shortestStep(state, from, target) : straightStep(from, target)
  if (to === undefined) {
    events.push({ type: 'finished', tick, outcome: 'stuck' })
    return { ...state, rewards, respawns, score, tick, status: 'stuck', events }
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

  if (status === 'running') {
    const ready = respawns.filter(({ tick: due }) => due <= tick)
    if (ready.length > 0) {
      rewards = [...rewards, ...ready.map(({ pos }) => rewardAt(pos, 'coin'))]
      respawns = respawns.filter(({ tick: due }) => due > tick)
    }
    if (tick >= state.maxTicks) status = 'infinite_loop'
  }
  if (status !== 'running') events.push({ type: 'finished', tick, outcome: status })
  return { ...state, cells, robot, rewards, respawns, score, damage, hacked, tick, status, events }
}
