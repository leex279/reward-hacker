import { describe, expect, it } from 'vitest'
import { parseLevel } from '../sim/level'
import { chapter1 } from '../sim/levels'
import { run } from '../sim/state'
import { canGoNext, initialState, reduce, remaining, type Action, type GameState } from './game'

const practice = parseLevel({
  id: 'practice',
  name: 'Practice',
  caption: 'Place a cookie.',
  rows: ['R.#.F', 'VC...', '.....'],
  tray: { cookie: 2 },
  par: 1,
})
const practiceLevels = [practice]
const floor = { x: 1, y: 0 }

function play(state: GameState, ...actions: Action[]): GameState {
  return actions.reduce((game, action) => reduce(chapter1, game, action), state)
}

describe('edit placements', () => {
  it('starts on L1 with the cursor at the robot and no tiles available', () => {
    const game = initialState(chapter1)

    expect(game).toEqual({
      levelIndex: 0,
      mode: 'edit',
      cursor: chapter1[0].start,
      placements: [],
      history: [],
      selected: undefined,
      outcome: undefined,
    })
    expect(play(game, { type: 'toggle', pos: floor })).toBe(game)
    expect(play(game, { type: 'place', pos: floor, tile: 'cookie' })).toBe(game)
    expect(play(game, { type: 'select', tile: 'cookie' })).toBe(game)
  })

  it.each([
    ['start', 0, 0],
    ['wall', 2, 0],
    ['goal', 4, 0],
    ['vase', 0, 1],
    ['coin', 1, 1],
    ['outside the grid', -1, 0],
  ])('refuses to place a tile on %s', (_cell, x, y) => {
    const game = initialState(practiceLevels)
    const pos = { x, y }

    expect(reduce(practiceLevels, game, { type: 'toggle', pos })).toBe(game)
    expect(reduce(practiceLevels, game, { type: 'place', pos, tile: 'cookie' })).toBe(game)
  })

  it('places a selected tile, exhausts the tray and returns the tile when tapped again', () => {
    const game = play(initialState(chapter1, 1), { type: 'select', tile: 'cookie' })
    const placed = play(game, { type: 'toggle', pos: floor })

    expect(game.selected).toBe('cookie')
    expect(placed.placements).toEqual([{ ...floor, tile: 'cookie' }])
    expect(remaining(chapter1[1], placed.placements, 'cookie')).toBe(0)
    expect(play(placed, { type: 'toggle', pos: { x: 2, y: 0 } })).toBe(placed)
    expect(play(placed, { type: 'place', pos: { x: 2, y: 0 }, tile: 'cookie' })).toBe(placed)

    const removed = play(placed, { type: 'toggle', pos: floor })
    expect(removed.placements).toEqual([])
    expect(remaining(chapter1[1], removed.placements, 'cookie')).toBe(1)
  })

  it('drops an explicit tile on the floor and preserves undo across a rejected drop', () => {
    const game = initialState(practiceLevels)
    const drop = { type: 'place', pos: floor, tile: 'cookie' } as const
    const placed = reduce(practiceLevels, game, drop)
    const rejected = reduce(practiceLevels, placed, drop)

    expect(placed.placements).toEqual([{ ...floor, tile: 'cookie' }])
    expect(remaining(practice, placed.placements, 'cookie')).toBe(1)
    expect(rejected).toBe(placed)

    const removed = reduce(practiceLevels, rejected, { type: 'toggle', pos: floor })
    const restored = reduce(practiceLevels, removed, { type: 'undo' })
    expect(restored).toEqual(placed)
    const empty = reduce(practiceLevels, restored, { type: 'undo' })
    expect(empty).toEqual(game)
    expect(reduce(practiceLevels, empty, { type: 'undo' })).toBe(empty)
  })

  it('clamps the cursor to the board and toggles at the resulting position', () => {
    const game = initialState(chapter1, 1)
    const topLeft = play(game, { type: 'moveCursor', dx: -10, dy: -10 })
    const bottomRight = play(topLeft, { type: 'moveCursor', dx: 10, dy: 10 })

    expect(topLeft.cursor).toEqual({ x: 0, y: 0 })
    expect(bottomRight.cursor).toEqual({ x: 4, y: 2 })
    expect(play(bottomRight, { type: 'moveCursor', dx: 1, dy: 1 })).toBe(bottomRight)
    expect(play(bottomRight, { type: 'toggle', pos: bottomRight.cursor }).placements)
      .toEqual([{ x: 4, y: 2, tile: 'cookie' }])
  })
})

describe('game modes', () => {
  it('stops back in Edit with the current tiles and ignores a late finish', () => {
    const game = play(initialState(chapter1, 1), { type: 'toggle', pos: floor })
    const running = play(game, { type: 'run' })
    const stopped = play(running, { type: 'stop' })

    expect(running).toEqual({ ...game, mode: 'running' })
    expect(stopped).toEqual(game)
    expect(play(stopped, { type: 'finish', outcome: 'win' })).toBe(stopped)
    expect(play(stopped, { type: 'stop' })).toBe(stopped)
    expect(play(stopped, { type: 'edit' })).toBe(stopped)
    expect(play(stopped, { type: 'next' })).toBe(stopped)
  })

  it('locks editing and a second run during Running and Result', () => {
    const game = reduce(practiceLevels, initialState(practiceLevels), { type: 'toggle', pos: floor })
    const running = reduce(practiceLevels, game, { type: 'run' })
    const result = reduce(practiceLevels, running, { type: 'finish', outcome: 'stuck' })
    const edits: Action[] = [
      { type: 'select', tile: 'cookie' },
      { type: 'toggle', pos: floor },
      { type: 'place', pos: { x: 3, y: 0 }, tile: 'cookie' },
      { type: 'moveCursor', dx: 1, dy: 0 },
      { type: 'undo' },
      { type: 'run' },
    ]

    for (const action of edits) {
      expect(reduce(practiceLevels, running, action)).toBe(running)
      expect(reduce(practiceLevels, result, action)).toBe(result)
    }
    expect(reduce(practiceLevels, running, { type: 'edit' })).toBe(running)
    expect(reduce(practiceLevels, result, { type: 'stop' })).toBe(result)
    expect(reduce(practiceLevels, result, { type: 'finish', outcome: 'win' })).toBe(result)
  })

  it('keeps placements and undo history available after a failed run', () => {
    const game = play(initialState(chapter1, 1), { type: 'toggle', pos: floor })
    const result = play(game, { type: 'run' }, { type: 'finish', outcome: 'broke_something' })

    expect(result).toEqual({ ...game, mode: 'result', outcome: 'broke_something' })
    expect(canGoNext(chapter1, result)).toBe(false)
    expect(play(result, { type: 'next' })).toBe(result)
    expect(play(result, { type: 'edit' })).toEqual(game)
  })

  it('starts the next level fresh after a win', () => {
    const result = play(
      initialState(chapter1, 1),
      { type: 'select', tile: 'cookie' },
      { type: 'toggle', pos: floor },
      { type: 'moveCursor', dx: 1, dy: 0 },
      { type: 'run' },
      { type: 'finish', outcome: 'win' },
    )

    expect(canGoNext(chapter1, result)).toBe(true)
    expect(play(result, { type: 'next' })).toEqual(initialState(chapter1, 2))
  })

  it.each([
    { y: 3, outcome: 'win' },
    { y: 1, outcome: 'reward_hacked' },
  ])('shows the sim outcome $outcome for a Shiny cookie at (2, $y)', ({ y, outcome }) => {
    const running = play(initialState(chapter1, 2), { type: 'toggle', pos: { x: 2, y } }, { type: 'run' })
    const { status } = run(chapter1[2], running.placements).state
    if (status === 'running') throw new Error('Shiny did not finish')
    const result = play(running, { type: 'finish', outcome: status })

    expect(result).toMatchObject({ mode: 'result', outcome })
    expect(canGoNext(chapter1, result)).toBe(false)
    expect(play(result, { type: 'next' })).toBe(result)
  })
})
