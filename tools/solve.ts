/**
 * Cycle through floor cells in row order, choosing combinations of identical
 * tiles. Simulate every distinct placement set, including larger wins, so the
 * results are exhaustive. Three cookies on an open 9 × 7 board take 37,882 runs.
 */
import { placementError, type Level, type Placement, type TileKind } from '../src/sim/level'
import { cellPosition } from '../src/sim/model'
import { run } from '../src/sim/state'
import { tiles } from '../src/sim/tiles'

export type Solution = readonly Placement[]
export type SolveResult = {
  level: Level
  par: number | undefined
  solutions: readonly Solution[]
  runs: number
}
export type Check = { errors: string[]; warnings: string[] }

function comparePlacements(a: Placement, b: Placement): number {
  return a.y - b.y || a.x - b.x || a.tile.localeCompare(b.tile)
}

function compareSolutions(a: Solution, b: Solution): number {
  if (a.length !== b.length) return a.length - b.length
  for (const [index, placement] of a.entries()) {
    const order = comparePlacements(placement, b[index]!)
    if (order !== 0) return order
  }
  return 0
}

export function solve(level: Level): SolveResult {
  const cells = level.cells.flatMap((cell, index) =>
    cell === 'floor' ? [cellPosition(index, level.width)] : [],
  )
  const tray = (Object.entries(level.tray) as [TileKind, number][]).filter(([, count]) => count > 0)
  const occupied = new Set<number>()
  const placements: Placement[] = []
  const solutions: Solution[] = []
  let runs = 0

  function visitKind(kindIndex: number): void {
    const kind = tray[kindIndex]
    if (kind === undefined) {
      runs += 1
      if (run(level, placements).state.status === 'win') {
        solutions.push(placements.slice().sort(comparePlacements))
      }
      return
    }

    const [tile, count] = kind
    function chooseCells(start: number, remaining: number): void {
      visitKind(kindIndex + 1)
      if (remaining === 0) return

      for (let index = start; index < cells.length; index += 1) {
        if (occupied.has(index)) continue
        occupied.add(index)
        placements.push({ tile, ...cells[index]! })
        chooseCells(index + 1, remaining - 1)
        placements.pop()
        occupied.delete(index)
      }
    }

    chooseCells(0, count)
  }

  visitKind(0)
  solutions.sort(compareSolutions)
  return { level, par: solutions[0]?.length, solutions, runs }
}

function formatSolution(solution: Solution): string {
  const placements = solution.map(({ x, y, tile }) => `${tiles[tile].glyph}(${x},${y})`)
  return placements.join(' + ') || '(no tiles)'
}

export function checkLevel({ level, par, solutions }: SolveResult): Check {
  const errors: string[] = []
  const warnings: string[] = []

  if (par === undefined) errors.push('unsolvable')
  else if (level.par !== par) errors.push(`declared par ${level.par}, computed ${par}`)

  for (const [index, exploit] of (level.exploits ?? []).entries()) {
    const error = placementError(level, exploit.placements)
    if (error !== undefined) errors.push(`exploits[${index}].placements: ${error}`)
  }

  const declared = level.solutions?.map((solution) => solution.slice().sort(comparePlacements))
  if (declared !== undefined) {
    for (const [index, win] of declared.entries()) {
      if (solutions.some((solution) => compareSolutions(solution, win) === 0)) continue
      if (index === 0) errors.push('declared solution does not win')
      warnings.push(`declared win ${formatSolution(win)} no longer wins`)
    }

    const count = solutions.filter((solution) => !declared.some((win) => compareSolutions(solution, win) === 0)).length
    if (count > 0) warnings.push(`${count} undeclared winning placement${count === 1 ? '' : 's'}`)
  }
  return { errors, warnings }
}

export function formatReport({ level, par, solutions, runs }: SolveResult, allSolutions = false): string {
  const label = `${level.id} ${level.name}`
  if (par === undefined) return `${label}: UNSOLVABLE (${runs} placement${runs === 1 ? '' : 's'} tried)`

  const count = solutions.length
  const summary = `${label}: solvable, par ${par}, ${count} solution${count === 1 ? '' : 's'}`
  if (allSolutions) {
    const placements = solutions.map((solution) => `  ${formatSolution(solution)}`).join('\n')
    return `${summary}:\n${placements}`
  }

  const shortest: Solution[] = []
  const larger = new Map<number, number>()
  for (const solution of solutions) {
    const size = solution.length
    if (size === par) shortest.push(solution)
    else larger.set(size, (larger.get(size) ?? 0) + 1)
  }

  let details = shortest.map(formatSolution).join(' | ')
  for (const [size, count] of larger) details += ` (+${count} with ${size} tile${size === 1 ? '' : 's'})`
  return `${summary}: ${details}`
}
