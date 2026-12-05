import { expect, it } from 'vitest'
import { noHint } from '../save/progress'
import type { HintProgress } from '../save/save'
import type { Level, Placement } from '../sim/level'
import { chapter1, chapter2, chapter3, levels } from '../sim/levels'
import { copy } from './copy'
import { closestSolution, hintUnlocked, hintView, nextHint, takeHint } from './hints'

const flagFirst = chapter1[7]
const firstCookie = { x: 0, y: 0, tile: 'cookie' } as const
const secondCookie = { x: 2, y: 2, tile: 'cookie' } as const
const coinRouteCookie = { x: 6, y: 3, tile: 'cookie' } as const

function take(level: Level, hint: HintProgress, board: readonly Placement[], fails: number) {
  return takeHint(hint, nextHint(level, hint, board, fails))
}

it('matches tile kind and position and offers the last missing tile at three failures', () => {
  const [canonical, coinRoute] = flagFirst.solutions!
  const board = [coinRouteCookie]
  expect(closestSolution(flagFirst, board)).toBe(coinRoute)
  expect(closestSolution(flagFirst, [{ ...coinRouteCookie, tile: 'sign' }])).toBe(canonical)

  const nudge = take(flagFirst, noHint, board, 3)
  expect(take(flagFirst, nudge, board, 3).tiles).toEqual([firstCookie])
  const almostDone = [firstCookie, coinRouteCookie]
  expect(take(flagFirst, nudge, almostDone, 3)).toEqual({ nudges: 1, tiles: [secondCookie] })
})

it('unlocks at three failures and spaces the rungs through Show solution', () => {
  const board = [] as const
  expect(closestSolution(flagFirst, board)).toBe(flagFirst.solutions![0])
  expect(hintUnlocked(2)).toBe(false)
  expect(take(flagFirst, noHint, board, 2)).toBe(noHint)
  expect(hintUnlocked(3)).toBe(true)
  expect(hintView(flagFirst, noHint, board).line).toBe(copy.hints.solvable)

  const nudge = take(flagFirst, noHint, board, 3)
  expect(hintView(flagFirst, nudge, board)).toEqual({ line: flagFirst.hints![0], cells: [] })
  const first = take(flagFirst, nudge, board, 3)
  expect(first.tiles).toEqual([firstCookie])
  expect(take(flagFirst, first, board, 3)).toBe(first)
  const second = take(flagFirst, first, board, 4)
  expect(second.tiles).toEqual([firstCookie, secondCookie])
  expect(take(flagFirst, second, board, 4)).toBe(second)
  expect(nextHint(flagFirst, second, board, 5)?.kind).toBe('reveal')
  const revealed = take(flagFirst, second, board, 5)
  expect(revealed.solution).toEqual(flagFirst.solutions![0])
  expect(take(flagFirst, revealed, board, 6)).toBe(revealed)
})

it('presents all configured nudges in order before showing a tile', () => {
  const level = { ...flagFirst, hints: ['First clue.', 'Second clue.'] }
  const first = take(level, noHint, [], 3)
  const second = take(level, first, [], 3)
  expect(hintView(level, first, []).line).toBe('First clue.')
  expect(hintView(level, second, [])).toEqual({ line: 'Second clue.', cells: [] })
  expect(nextHint(level, second, [], 3)?.kind).toBe('tile')
})

it('ranks a changed board by placed tiles and remembers which tile hints were spent', () => {
  const level = chapter3[4]
  const nudge = take(level, noHint, [], 3)
  const first = take(level, nudge, [], 3)
  expect(first.tiles).toEqual([{ x: 2, y: 1, tile: 'sign' }])

  const board = [{ x: 3, y: 3, tile: 'cake' }] as const
  expect(hintView(level, first, board).cells).toEqual([])
  expect(take(level, first, board, 3)).toBe(first)
  const second = take(level, first, board, 4)
  expect(hintView(level, second, board).cells).toEqual([{ x: 1, y: 0, tile: 'sign', action: 'place' }])
  expect(take(level, second, board, 5).solution).toEqual(level.solutions![2])
})

it('offers a single-tile solution as an ordinary tile hint', () => {
  const tieBreak = chapter1[4]
  const nudge = take(tieBreak, noHint, [], 3)
  const tile = take(tieBreak, nudge, [], 3)
  expect(tile.tiles).toEqual(tieBreak.solutions![0])
  expect(nextHint(tieBreak, tile, [], 4)).toBeUndefined()
})

it.each([chapter1[1], chapter2[0], chapter3[0]])('uses the $robot nudge for omitted and empty hint lines', (level) => {
  for (const variant of [{ ...level, hints: undefined }, { ...level, hints: [] }]) {
    const nudge = take(variant, noHint, [], 3)
    expect(hintView(variant, nudge, []).line).toBe(copy.hints.robots[level.robot])
  }
})

it('provides custom nudges on the ten levels named in the issue', () => {
  const ids = ['ch1-05', 'ch1-06', 'ch1-07', 'ch1-08', 'ch2-05', 'ch2-06', 'ch2-07', 'ch3-03', 'ch3-04', 'ch3-05']
  for (const id of ids) {
    const level = levels.find((candidate) => candidate.id === id)!
    expect(level.hints?.length, id).toBeGreaterThan(0)
  }
})
