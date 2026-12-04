import { expect, it } from 'vitest'
import { chapter1, chapter2 } from '../sim/levels'
import { copy } from './copy'
import { closestSolution, hintLine, hintUnlocked, nextHint, noHint, takeHint } from './hints'

const flagFirst = chapter1[7]
const firstCookie = { x: 0, y: 0, tile: 'cookie' } as const
const secondCookie = { x: 2, y: 2, tile: 'cookie' } as const
const coinRouteCookie = { x: 6, y: 3, tile: 'cookie' } as const

it('matches the tile kind as well as coordinates and hints the closest route', () => {
  const [canonical, coinRoute] = flagFirst.solutions!
  const board = [coinRouteCookie]
  expect(closestSolution(flagFirst, board)).toBe(coinRoute)
  expect(closestSolution(flagFirst, [{ ...coinRouteCookie, tile: 'sign' }])).toBe(canonical)

  const nudge = takeHint(flagFirst, noHint, board, 3)
  const tile = takeHint(flagFirst, nudge, board, 3)
  expect(tile.ghosts).toEqual([firstCookie])
  expect(nextHint(flagFirst, tile, board, 4)).toBeUndefined()
  expect(takeHint(flagFirst, tile, board, 5)).toMatchObject({
    ghosts: [firstCookie, secondCookie], revealed: true,
  })
})

it('unlocks at three failures, spaces tile rungs, and reserves the final tile for the reveal', () => {
  const board = [] as const
  expect(closestSolution(flagFirst, board)).toBe(flagFirst.solutions![0])
  expect(hintUnlocked(noHint, 2)).toBe(false)
  expect(hintLine(flagFirst, noHint, 2)).toBeUndefined()
  expect(takeHint(flagFirst, noHint, board, 2)).toBe(noHint)
  expect(hintUnlocked(noHint, 3)).toBe(true)
  expect(hintLine(flagFirst, noHint, 3)).toBe(copy.hints.solvable)

  const nudge = takeHint(flagFirst, noHint, board, 3)
  expect(hintLine(flagFirst, nudge, 3)).toBe(flagFirst.hints![0])
  expect(nudge.ghosts).toEqual([])
  const first = takeHint(flagFirst, nudge, board, 3)
  expect(first.ghosts).toEqual([firstCookie])
  expect(takeHint(flagFirst, first, board, 3)).toBe(first)
  const second = takeHint(flagFirst, first, board, 4)
  expect(second.ghosts).toEqual([firstCookie, secondCookie])
  expect(takeHint(flagFirst, second, board, 4)).toBe(second)
  expect(nextHint(flagFirst, second, board, 5)?.kind).toBe('reveal')
  const revealed = takeHint(flagFirst, second, board, 5)
  expect(revealed).toMatchObject({ ghosts: flagFirst.solutions![0], revealed: true })
  expect(takeHint(flagFirst, revealed, board, 6)).toBe(revealed)
})

it('presents all configured nudges in order before showing a tile', () => {
  const level = { ...flagFirst, hints: ['First clue.', 'Second clue.'] }
  const first = takeHint(level, noHint, [], 3)
  const second = takeHint(level, first, [], 3)
  expect(hintLine(level, first, 3)).toBe('First clue.')
  expect(hintLine(level, second, 3)).toBe('Second clue.')
  expect(second.ghosts).toEqual([])
  expect(nextHint(level, second, [], 3)?.kind).toBe('tile')
})

it('reserves the only tile for Show solution on Tie Break', () => {
  const tieBreak = chapter1[4]
  const nudge = takeHint(tieBreak, noHint, [], 3)
  expect(nextHint(tieBreak, nudge, [], 4)).toBeUndefined()
  expect(nextHint(tieBreak, nudge, [], 5)?.kind).toBe('reveal')
  expect(takeHint(tieBreak, nudge, [], 5).ghosts).toEqual(tieBreak.solutions![0])
})

it('uses the robot nudge on a level without custom hints', () => {
  const pathfinder = chapter2[0]
  const nudge = takeHint(pathfinder, noHint, [], 3)
  expect(hintLine(pathfinder, nudge, 3)).toBe(copy.hints.robots.pathfinder)
})
