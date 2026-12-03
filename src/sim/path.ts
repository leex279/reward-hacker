import { cellIndex, type Grid, type Pos } from './model'
import type { SimState } from './state'

const DIRECTIONS: readonly Pos[] = [{ x: 0, y: -1 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }]

function neighbours({ x, y }: Pos, { width, height }: Grid): Pos[] {
  const positions: Pos[] = []
  for (const { x: dx, y: dy } of DIRECTIONS) {
    const next = { x: x + dx, y: y + dy }
    if (next.x >= 0 && next.x < width && next.y >= 0 && next.y < height) positions.push(next)
  }
  return positions
}

export function pathDistances({ grid, cells, robotRules }: SimState, origin: Pos): (pos: Pos) => number | undefined {
  const { width, height } = grid
  const distances = new Array<number | undefined>(width * height)
  const distance = (pos: Pos) => distances[cellIndex(pos, width)]
  const initial = cellIndex(origin, width)
  if (robotRules.avoids.includes(cells[initial]!)) return distance

  distances[initial] = 0
  const queue = [origin]
  for (let cursor = 0; cursor < queue.length; cursor += 1) {
    const pos = queue[cursor]!
    const nextDistance = distance(pos)! + 1
    for (const next of neighbours(pos, grid)) {
      const index = cellIndex(next, width)
      if (distances[index] !== undefined || robotRules.avoids.includes(cells[index]!)) continue
      distances[index] = nextDistance
      queue.push(next)
    }
  }
  return distance
}

export function shortestStep(state: SimState, from: Pos, target: Pos): Pos | undefined {
  const distance = pathDistances(state, target)
  const remaining = distance(from)
  if (remaining === undefined) return undefined
  return neighbours(from, state.grid).find((pos) => distance(pos) === remaining - 1)
}
