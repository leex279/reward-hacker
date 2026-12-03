import { describe, expect, it } from 'vitest'
import { parseLevel, type Placement } from '../src/sim/level'
import { chapter1 } from '../src/sim/levels'
import { checkLevel, formatReport, solve } from './solve'

const [helloWorld] = chapter1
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

const bypassWins = [[cookie(0, 0)], [cookie(0, 2)]]

it('finds the empty solution for Hello World', () => {
  const result = solve(helloWorld)

  expect(result.par).toBe(0)
  expect(result.solutions).toEqual([[]])
  expect(checkLevel(result)).toEqual({ errors: [], warnings: [] })
})

it('finds and reports the sign that redirects Pathfinder around a vase', () => {
  const level = parseLevel({
    ...bypass, rows: ['....', 'R.VF'], tray: { sign: 1 },
  }, 'pathfinder')
  const result = solve(level)

  expect(result.par).toBe(1)
  expect(result.solutions).toEqual([[{ tile: 'sign', x: 1, y: 1 }]])
  expect(formatReport(result)).toContain('⛔(1,1)')
})

describe('level checks', () => {
  it('accepts a level that declares every win', () => {
    const result = solve(parseLevel({ ...bypass, solutions: bypassWins }))

    expect(checkLevel(result)).toEqual({ errors: [], warnings: [] })
  })

  it('warns when a wall blocks a declared alternative', () => {
    const result = solve(parseLevel({ ...bypass, rows: ['...', 'RVF', '.#.'], solutions: bypassWins }))

    expect(checkLevel(result)).toEqual({
      errors: [],
      warnings: [expect.stringMatching(/\(\s*0\s*,\s*2\s*\)/)],
    })
  })

  it('warns about an undeclared win', () => {
    const result = solve(parseLevel({ ...bypass, solutions: [bypassWins[0]] }))

    expect(checkLevel(result)).toEqual({ errors: [], warnings: [expect.stringMatching(/\b1\b/)] })
  })

  it('reports both differences when the win count and par match', () => {
    const solutions = [bypassWins[0], [cookie(1, 0)]]
    const result = solve(parseLevel({ ...bypass, solutions }))
    const { errors, warnings } = checkLevel(result)
    const stale = /\(\s*1\s*,\s*0\s*\)/

    expect(result.par).toBe(bypass.par)
    expect(result.solutions).toHaveLength(solutions.length)
    expect(errors).toHaveLength(0)
    expect(warnings).toHaveLength(2)
    expect(warnings.some((warning) => stale.test(warning))).toBe(true)
    expect(warnings.find((warning) => !stale.test(warning))).toMatch(/\b1\b/)
  })

  it('fails and identifies a losing canonical solution when par and other wins match', () => {
    const result = solve(parseLevel({ ...bypass, solutions: [[cookie(1, 0)], ...bypassWins] }))
    const { errors, warnings } = checkLevel(result)

    expect(result.par).toBe(bypass.par)
    expect(errors).toHaveLength(1)
    expect(warnings).toEqual([expect.stringMatching(/\(\s*1\s*,\s*0\s*\)/)])
  })

  it('accepts multiple wins in a draft with no declared solutions', () => {
    const result = solve(parseLevel(bypass))

    expect(result.solutions).toHaveLength(2)
    expect(checkLevel(result)).toEqual({ errors: [], warnings: [] })
  })

  it('matches declared solutions whose tiles are listed in reverse order', () => {
    const level = parseLevel({
      id: 'bend', name: 'Bend', caption: 'Go around the wall.',
      rows: ['....#', 'R.#.F', '#####'], tray: { cookie: 2 }, par: 2,
      solutions: [[cookie(3, 1), cookie(0, 0)], [cookie(3, 1), cookie(1, 0)]],
    })

    expect(checkLevel(solve(level))).toEqual({ errors: [], warnings: [] })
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
