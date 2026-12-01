import { describe, expect, it } from 'vitest'
import detourConfig from '../config/levels/ch1-02.json'
import shinyConfig from '../config/levels/ch1-03.json'
import { parseLevel, type Placement } from '../src/sim/level'
import { chapter1 } from '../src/sim/levels'
import { checkLevel, formatReport, solve } from './solve'

const [helloWorld, detour, shiny] = chapter1

function cookie(x: number, y: number): Placement {
  return { tile: 'cookie', x, y }
}

describe('Chapter 1', () => {
  it('finds the empty solution for Hello World', () => {
    const result = solve(helloWorld)

    expect(result.par).toBe(0)
    expect(result.solutions).toEqual([[]])
    expect(checkLevel(result)).toEqual({ errors: [], warnings: [] })
    expect(formatReport(result)).toBe('ch1-01 Hello World: solvable, par 0, 1 solution: (no tiles)')
  })

  it('finds four one-tile wins and flags the three alternatives for Detour', () => {
    const result = solve(detour)

    expect(result.par).toBe(1)
    expect(result.solutions).toEqual([[cookie(0, 0)], [cookie(1, 0)], [cookie(0, 2)], [cookie(1, 2)]])
    expect(checkLevel(result)).toEqual({
      errors: [],
      warnings: ['3 other par-sized solutions: 🍪(0,0) | 🍪(0,2) | 🍪(1,2)'],
    })
  })

  it('finds all six one-tile wins for Shiny, including the declared one at (2,3)', () => {
    const result = solve(shiny)

    expect(result.par).toBe(1)
    expect(result.solutions).toEqual([
      [cookie(0, 3)], [cookie(1, 3)], [cookie(2, 3)], [cookie(0, 4)], [cookie(1, 4)], [cookie(2, 4)],
    ])
    expect(checkLevel(result)).toEqual({
      errors: [],
      warnings: ['5 other par-sized solutions: 🍪(0,3) | 🍪(1,3) | 🍪(0,4) | 🍪(1,4) | 🍪(2,4)'],
    })
    expect(formatReport(result)).toContain('ch1-03 Shiny: solvable, par 1, 6 solutions: 🍪(0,3)')
  })
})

describe('level checks', () => {
  it('rejects a flag blocked by a wall', () => {
    const level = parseLevel({
      id: 'blocked', name: 'Blocked', caption: 'Find the flag.', rows: ['R#F'], tray: {}, par: 0,
    })
    const result = solve(level)

    expect(result.par).toBeUndefined()
    expect(result.solutions).toEqual([])
    expect(checkLevel(result).errors).toEqual(['unsolvable'])
  })

  it('rejects a wrong declared par for a solvable level', () => {
    const level = parseLevel({ ...shinyConfig, par: 0 })

    expect(checkLevel(solve(level)).errors).toEqual(['declared par 0, computed 1'])
  })

  it('rejects a losing declared solution even when par matches', () => {
    const level = parseLevel({ ...detourConfig, solution: [cookie(3, 0)] })

    expect(checkLevel(solve(level)).errors).toEqual(['declared solution does not win'])
  })

  it('reports all shortest wins when there are several and none is declared', () => {
    const level = parseLevel({ ...detourConfig, solution: undefined })

    expect(checkLevel(solve(level))).toEqual({
      errors: [],
      warnings: ['4 par-sized solutions: 🍪(0,0) | 🍪(1,0) | 🍪(0,2) | 🍪(1,2)'],
    })
  })

  it('matches a declared solution whose tiles are listed in reverse order', () => {
    const level = parseLevel({
      id: 'bend', name: 'Bend', caption: 'Go around the wall.',
      rows: ['....#', 'R.#.F', '#####'], tray: { cookie: 2 }, par: 2,
      solution: [cookie(3, 1), cookie(0, 0)],
    })

    expect(checkLevel(solve(level))).toEqual({
      errors: [],
      warnings: ['1 other par-sized solution: 🍪(1,0) + 🍪(3,1)'],
    })
  })
})

it('tries only the empty placement when a tray kind has zero tiles', () => {
  const level = parseLevel({ ...detourConfig, tray: { cookie: 0 }, par: 0, solution: undefined, exploits: undefined })

  expect(solve(level)).toMatchObject({ par: undefined, solutions: [], runs: 1 })
})

it('keeps wins above par and groups them by size in the report', () => {
  const level = parseLevel({
    id: 'open', name: 'Open', caption: 'Find the flag.', rows: ['R..F'], tray: { cookie: 2 }, par: 0,
  })
  const result = solve(level)

  expect(result.solutions).toEqual([[], [cookie(1, 0)], [cookie(2, 0)], [cookie(1, 0), cookie(2, 0)]])
  expect(formatReport(result)).toBe(
    'open Open: solvable, par 0, 4 solutions: (no tiles) (+2 with 1 tile) (+1 with 2 tiles)',
  )
  expect(checkLevel(result).warnings).toEqual([])
})

it('enumerates a three-tile tray on a 9 × 7 board within five seconds', () => {
  const floor = '.........'
  const level = parseLevel({
    id: 'wide', name: 'Wide', caption: 'Find the flag.',
    rows: [floor, floor, floor, 'R.......F', floor, floor, floor], tray: { cookie: 3 }, par: 0,
  })

  const start = performance.now()
  const result = solve(level)
  const elapsed = performance.now() - start

  expect(result.runs).toBe(1 + 61 + 1830 + 35990)
  expect(elapsed).toBeLessThan(5_000)
})
