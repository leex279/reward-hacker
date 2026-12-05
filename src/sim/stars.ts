import type { Bonus, Level, Placement } from './level'
import { run, type SimEvent, type SimState } from './state'

export const MAX_STARS = 3
export type StarResult = { solved: boolean; par: boolean; bonus: boolean; stars: 0 | 1 | 2 | 3 }
export type EarnedStars = Exclude<StarResult['stars'], 0>

/** A win after Show solution earns just the solve star (spec D17). */
export function awardStars(stars: EarnedStars, revealed: boolean): EarnedStars {
  return revealed ? 1 : stars
}

export function maxStars(level: Level): number {
  return level.bonus === undefined ? MAX_STARS - 1 : MAX_STARS
}

function meetsBonus(kind: Bonus['kind'], state: SimState, log: readonly SimEvent[]): boolean {
  switch (kind) {
    case 'no_rewards_left': return state.rewards.length === 0
    case 'collect_coin': return log.some((event) => event.type === 'ate' && event.reward === 'coin')
  }
}

export function scoreRun(level: Level, placements: readonly Placement[]): StarResult {
  const { state, log } = run(level, placements)
  const solved = state.status === 'win'
  const par = solved && placements.length <= level.par
  const bonus = solved && level.bonus !== undefined && meetsBonus(level.bonus.kind, state, log)
  const stars = (Number(solved) + Number(par) + Number(bonus)) as StarResult['stars']
  return { solved, par, bonus, stars }
}
