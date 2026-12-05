import type { HintProgress } from '../save/save'
import type { Level, Placement } from '../sim/level'
import { copy } from './copy'

const HINT_AFTER = 3
const REVEAL_AFTER = 5

export type HintCell = Placement & { readonly action: 'place' | 'replace' | 'remove' }
type Rung = { kind: 'nudge' } | { kind: 'tile'; tile: Placement } | { kind: 'reveal'; solution: readonly Placement[] }

function hasPlacement(board: readonly Placement[], { x, y, tile }: Placement): boolean {
  return board.some((placed) => placed.x === x && placed.y === y && placed.tile === tile)
}

export function closestSolution(
  level: Level, board: readonly Placement[], shown: readonly Placement[] = [],
): readonly Placement[] | undefined {
  let closest: readonly Placement[] | undefined
  let bestOverlap = -1
  let bestShown = 0
  for (const solution of level.solutions ?? []) {
    const overlap = solution.filter((tile) => hasPlacement(board, tile)).length
    const shownOverlap = solution.filter((tile) => hasPlacement(shown, tile)).length
    if (overlap > bestOverlap || (overlap === bestOverlap && shownOverlap > bestShown)) {
      closest = solution
      bestOverlap = overlap
      bestShown = shownOverlap
    }
  }
  return closest
}

function nudges(level: Level): readonly string[] {
  return level.hints?.length ? level.hints : [copy.hints.robots[level.robot]]
}

export function nextHint(level: Level, hint: HintProgress, placements: readonly Placement[], fails: number): Rung | undefined {
  if (!hintUnlocked(fails) || hint.solution !== undefined) return
  if (hint.nudges < nudges(level).length) return { kind: 'nudge' }

  const solution = closestSolution(level, placements)
  if (solution === undefined) return
  const missing = solution.filter((tile) => !hasPlacement(placements, tile))
  const nextTileAt = HINT_AFTER + hint.tiles.length
  if (nextTileAt < REVEAL_AFTER && fails >= nextTileAt) {
    const tile = missing.find((placement) => !hasPlacement(hint.tiles, placement))
    if (tile !== undefined) return { kind: 'tile', tile }
  }
  if (fails >= REVEAL_AFTER && (missing.length > 0 || placements.length !== solution.length)) {
    return { kind: 'reveal', solution }
  }
}

export function takeHint(hint: HintProgress, rung: Rung | undefined): HintProgress {
  switch (rung?.kind) {
    case 'nudge': return { ...hint, nudges: hint.nudges + 1 }
    case 'tile': return { ...hint, tiles: [...hint.tiles, rung.tile] }
    case 'reveal': return { ...hint, solution: rung.solution }
    default: return hint
  }
}

export function hintView(level: Level, hint: HintProgress, placements: readonly Placement[]) {
  const closest = hint.solution ?? closestSolution(level, placements, hint.tiles) ?? []
  const targets = hint.solution ?? hint.tiles.filter((tile) => hasPlacement(closest, tile))
  const atCell = ({ x, y }: Placement) => (candidate: Placement) => candidate.x === x && candidate.y === y
  const cells: HintCell[] = []
  for (const target of targets) {
    const placed = placements.find(atCell(target))
    if (placed?.tile !== target.tile) cells.push({ ...target, action: placed === undefined ? 'place' : 'replace' })
  }
  if (hint.solution !== undefined) {
    for (const placed of placements) {
      if (!targets.some(atCell(placed))) cells.push({ ...placed, action: 'remove' })
    }
  }
  const lines = nudges(level)
  const nudge = lines[Math.min(hint.nudges, lines.length) - 1] ?? copy.hints.solvable
  return { cells, line: cells.some(({ action }) => action !== 'place') ? copy.hints.clear : nudge }
}

export function hintUnlocked(fails: number): boolean {
  return fails >= HINT_AFTER
}
