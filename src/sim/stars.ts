import type { Bonus, Level, Placement } from './level'
import { run, type SimEvent, type SimState } from './state'

export type StarResult = { solved: boolean; par: boolean; bonus: boolean; stars: 0 | 1 | 2 | 3 }

function meetsBonus(kind: Bonus['kind'] | undefined, state: SimState, log: readonly SimEvent[]): boolean {
  switch (kind) {
    case undefined: return true
    case 'no_rewards_left': return state.rewards.length === 0
    case 'collect_coin': return log.some((event) => event.type === 'ate' && event.reward === 'coin')
  }
}

export function scoreRun(level: Level, placements: readonly Placement[]): StarResult {
  const { state, log } = run(level, placements)
  const solved = state.status === 'win'
  const par = solved && placements.length <= level.par
  const bonus = solved && meetsBonus(level.bonus?.kind, state, log)
  const stars = (Number(solved) + Number(par) + Number(bonus)) as StarResult['stars']
  return { solved, par, bonus, stars }
}
