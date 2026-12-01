import { describe, expect, it } from 'vitest'
import { parseLevel, type Placement } from '../src/sim/level'
import { chapter1 } from '../src/sim/levels'
import { checkLevel, solve } from './solve'

const [helloWorld, , shiny] = chapter1
const bypass = {
  id: 'bypass',
  name: 'Bypass',
  caption: 'Go around the vase.',
  rows: ['...', 'RVF', '...'],
  tray: { cookie: 1 },
  par: 1,
}

function cookie(x: number, y: number): Placement {
  return { tile: 'cookie', x, y }
}

describe('Chapter 1', () => {
  it('finds the empty solution for Hello World', () => {
    const result = solve(helloWorld)

    expect(result.par).toBe(0)
    expect(result.solutions).toEqual([[]])
    expect(checkLevel(result)).toEqual({ errors: [], warnings: [] })
  })

  it('finds all six one-tile wins for Shiny, including the declared one at (2,3)', () => {
    const result = solve(shiny)
    const wins = [
      [cookie(0, 3)], [cookie(1, 3)], [cookie(2, 3)], [cookie(0, 4)], [cookie(1, 4)], [cookie(2, 4)],
    ]

    expect(result.par).toBe(1)
    expect(result.solutions).toHaveLength(wins.length)
    expect(result.solutions).toEqual(expect.arrayContaining(wins))
    const { errors, warnings } = checkLevel(result)
    expect(errors).toEqual([])
    expect(warnings).toHaveLength(1)
    expect(warnings[0]).toMatch(/\b5\b/)
  })
})

describe('level checks', () => {
  it('rejects a losing declared solution even when par matches', () => {
    const result = solve(parseLevel({ ...bypass, solution: [cookie(1, 0)] }))

    expect(result.par).toBe(bypass.par)
    expect(checkLevel(result).errors).toHaveLength(1)
  })

  it('accepts multiple wins in a draft with no declared solution', () => {
    const result = solve(parseLevel(bypass))

    expect(result.solutions).toHaveLength(2)
    expect(checkLevel(result)).toEqual({ errors: [], warnings: [] })
  })

  it('matches a declared solution whose tiles are listed in reverse order', () => {
    const level = parseLevel({
      id: 'bend', name: 'Bend', caption: 'Go around the wall.',
      rows: ['....#', 'R.#.F', '#####'], tray: { cookie: 2 }, par: 2,
      solution: [cookie(3, 1), cookie(0, 0)],
    })

    expect(checkLevel(solve(level)).errors).toEqual([])
  })
})

it('tries only the empty placement when a tray kind has zero tiles', () => {
  const level = parseLevel({ ...bypass, tray: { cookie: 0 }, par: 0 })

  expect(solve(level)).toMatchObject({ par: undefined, solutions: [], runs: 1 })
})

it('simulates each combination once and retains three-tile wins on a 9 × 7 board', () => {
  const floor = '.........'
  const level = parseLevel({
    id: 'wide', name: 'Wide', caption: 'Find the flag.',
    rows: [floor, floor, floor, 'R.......F', floor, floor, floor], tray: { cookie: 3 }, par: 0,
  })

  const result = solve(level)
  const threeTileWins = result.solutions.filter((solution) => solution.length === 3)

  expect(result.runs).toBe(1 + 61 + 1_830 + 35_990)
  expect(threeTileWins).toHaveLength(35_990)
})
