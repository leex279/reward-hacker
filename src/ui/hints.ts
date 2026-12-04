import type { Level, Placement } from '../sim/level'
import { copy } from './copy'

const HINT_AFTER = 3
const REVEAL_AFTER = 5

export type Hint = {
  readonly taken: number
  readonly ghosts: readonly Placement[]
  readonly revealed: boolean
}

export const noHint: Hint = { taken: 0, ghosts: [], revealed: false }

type Rung = { kind: 'nudge' } | { kind: 'tile' | 'reveal'; ghosts: readonly Placement[] }

function hasPlacement(board: readonly Placement[], { x, y, tile }: Placement): boolean {
  return board.some((placed) => placed.x === x && placed.y === y && placed.tile === tile)
}

export function closestSolution(level: Level, board: readonly Placement[]): readonly Placement[] | undefined {
  let closest: readonly Placement[] | undefined
  let bestOverlap = -1
  for (const solution of level.solutions ?? []) {
    const overlap = solution.filter((tile) => hasPlacement(board, tile)).length
    if (overlap > bestOverlap) {
      closest = solution
      bestOverlap = overlap
    }
  }
  return closest
}

function nudges(level: Level): readonly string[] {
  return level.hints ?? [copy.hints.robots[level.robot]]
}

export function nextHint(level: Level, hint: Hint, placements: readonly Placement[], fails: number): Rung | undefined {
  if (fails < HINT_AFTER || hint.revealed) return
  const tilesTaken = hint.taken - nudges(level).length
  if (tilesTaken < 0) return { kind: 'nudge' }

  const board = [...placements, ...hint.ghosts]
  const solution = closestSolution(level, board)
  if (solution === undefined) return
  const unrevealed = solution.filter((tile) => !hasPlacement(board, tile))
  // Keep the last unknown tile for the full reveal.
  if (unrevealed.length > 1 && fails >= HINT_AFTER + tilesTaken) {
    const ghosts = hint.ghosts.filter((tile) => hasPlacement(solution, tile))
    return { kind: 'tile', ghosts: [...ghosts, unrevealed[0]!] }
  }
  if (unrevealed.length > 0 && fails >= REVEAL_AFTER) {
    return { kind: 'reveal', ghosts: solution.filter((tile) => !hasPlacement(placements, tile)) }
  }
}

export function takeHint(level: Level, hint: Hint, placements: readonly Placement[], fails: number): Hint {
  const next = nextHint(level, hint, placements, fails)
  return next === undefined ? hint : {
    taken: hint.taken + 1,
    ghosts: next.kind === 'nudge' ? hint.ghosts : next.ghosts,
    revealed: next.kind === 'reveal',
  }
}

export function hintLine(level: Level, hint: Hint, fails: number): string | undefined {
  if (hint.taken === 0) return hintUnlocked(hint, fails) ? copy.hints.solvable : undefined
  const lines = nudges(level)
  return lines[Math.min(hint.taken, lines.length) - 1]
}

export function hintUnlocked(hint: Hint, fails: number): boolean {
  return fails >= HINT_AFTER || hint.taken > 0
}
