import { describe, expect, it } from 'vitest'
import { parseLevel } from '../sim/level'
import { chapter1 } from '../sim/levels'
import type { FailureOutcome } from '../sim/state'
import { canGoNext, cue, initialState, reduce, remaining, type Action, type GameState } from './game'

const practice = parseLevel({
  id: 'practice',
  name: 'Practice',
  caption: 'Place a cookie.',
  rows: ['R.#.F', 'V..C.', '.....'],
  tray: { cookie: 2 },
  par: 1,
})
const practiceLevels = [practice]
const floor = { x: 1, y: 0 }
const win = { type: 'finish', outcome: 'win', stars: { solved: true, par: true, bonus: true, stars: 3 } } as const

function fail(outcome: FailureOutcome): Extract<Action, { type: 'finish' }> {
  return { type: 'finish', outcome, stars: { solved: false, par: false, bonus: false, stars: 0 } }
}

function play(state: GameState, ...actions: Action[]): GameState {
  return actions.reduce((game, action) => reduce(chapter1, game, action), state)
}

describe('edit placements', () => {
  it('starts on L1 with the cursor at the robot and no tiles available', () => {
    const game = initialState(chapter1)

    expect(game).toEqual({
      levelIndex: 0,
      mode: 'edit',
      fresh: true,
      cursor: chapter1[0].start,
      placements: [],
      history: [],
      selected: undefined,
      outcome: undefined,
      stars: undefined,
    })
    expect(play(game, { type: 'toggle', pos: floor })).toEqual({ ...game, cursor: floor })
    expect(play(game, { type: 'place', pos: floor, tile: 'cookie' })).toBe(game)
    expect(play(game, { type: 'select', tile: 'cookie' })).toBe(game)
  })

  it.each([
    ['robot start', 0, 0],
    ['wall', 2, 0],
    ['goal', 4, 0],
    ['vase', 0, 1],
    ['coin', 3, 1],
  ])('refuses to place a tile on %s', (_cell, x, y) => {
    const game = reduce(practiceLevels, initialState(practiceLevels), { type: 'select', tile: 'cookie' })
    const pos = { x, y }

    expect(reduce(practiceLevels, game, { type: 'toggle', pos })).toEqual({ ...game, cursor: pos })
    expect(reduce(practiceLevels, game, { type: 'place', pos, tile: 'cookie' })).toBe(game)
  })

  it('places a selected tile, exhausts the tray and returns the tile when tapped again', () => {
    const game = play(initialState(chapter1, 1), { type: 'select', tile: 'cookie' })
    const placed = play(game, { type: 'toggle', pos: floor })

    expect(game.selected).toBe('cookie')
    expect(placed.placements).toEqual([{ ...floor, tile: 'cookie' }])
    expect(remaining(chapter1[1], placed.placements, 'cookie')).toBe(0)
    const other = { x: 2, y: 0 }
    expect(play(placed, { type: 'toggle', pos: other })).toEqual({ ...placed, cursor: other })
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
    expect(restored).toEqual({ ...placed, cursor: floor })
    const empty = reduce(practiceLevels, restored, { type: 'undo' })
    expect(empty).toEqual({ ...game, cursor: floor, fresh: false })
    expect(reduce(practiceLevels, empty, { type: 'undo' })).toBe(empty)
  })

  it('clamps the cursor to the board and toggles at the resulting position', () => {
    const game = initialState(chapter1, 1)
    const topLeft = play(game, { type: 'moveCursor', dx: -10, dy: -10 })
    const bottomRight = play(topLeft, { type: 'moveCursor', dx: 10, dy: 10 })

    expect(topLeft.cursor).toEqual({ x: 0, y: 0 })
    expect(bottomRight.cursor).toEqual({ x: 4, y: 2 })
    expect(play(bottomRight, { type: 'moveCursor', dx: 1, dy: 1 })).toBe(bottomRight)
    expect(play(bottomRight, { type: 'toggleCursor' }).placements)
      .toEqual([{ x: 4, y: 2, tile: 'cookie' }])
  })
})

describe('game modes', () => {
  it('stops back in Edit with the current tiles and ignores a late finish', () => {
    const game = play(initialState(chapter1, 1), { type: 'place', pos: floor, tile: 'cookie' })
    const running = play(game, { type: 'run' })
    const stopped = play(running, { type: 'stop' })

    expect(running).toEqual({ ...game, mode: 'running' })
    expect(stopped).toEqual(game)
    expect(play(stopped, win)).toBe(stopped)
    expect(play(stopped, { type: 'stop' })).toBe(stopped)
    expect(play(stopped, { type: 'edit' })).toBe(stopped)
    expect(play(stopped, { type: 'next' })).toBe(stopped)
  })

  it('locks editing and a second run during Running, Result and Complete', () => {
    const placed = reduce(practiceLevels, initialState(practiceLevels), { type: 'place', pos: floor, tile: 'cookie' })
    const game = reduce(practiceLevels, placed, { type: 'moveCursor', dx: 1, dy: 0 })
    const running = reduce(practiceLevels, game, { type: 'run' })
    const result = reduce(practiceLevels, running, fail('stuck'))
    const complete = reduce(practiceLevels, running, win)
    const edits: Action[] = [
      { type: 'select', tile: 'cookie' },
      { type: 'toggle', pos: floor },
      { type: 'toggleCursor' },
      { type: 'place', pos: { x: 3, y: 0 }, tile: 'cookie' },
      { type: 'moveCursor', dx: 1, dy: 0 },
      { type: 'undo' },
      { type: 'run' },
    ]

    for (const action of edits) {
      expect(reduce(practiceLevels, running, action)).toBe(running)
      expect(reduce(practiceLevels, result, action)).toBe(result)
      expect(reduce(practiceLevels, complete, action)).toBe(complete)
    }
    expect(reduce(practiceLevels, running, { type: 'edit' })).toBe(running)
    expect(reduce(practiceLevels, result, { type: 'stop' })).toBe(result)
    expect(reduce(practiceLevels, result, win)).toBe(result)
    expect(reduce(practiceLevels, running, { type: 'levels' })).toBe(running)
  })

  it('keeps placements and undo history available after a reward hack', () => {
    const game = play(initialState(chapter1, 1), { type: 'place', pos: floor, tile: 'cookie' })
    const finish = fail('reward_hacked')
    const result = play(game, { type: 'run' }, finish)

    expect(result).toEqual({ ...game, mode: 'result', outcome: 'reward_hacked', stars: finish.stars })
    expect(canGoNext(chapter1, result)).toBe(false)
    expect(play(result, { type: 'next' })).toBe(result)
    expect(play(result, { type: 'edit' })).toEqual(game)
  })

  it('retains the winning attempt in Complete and starts the next level fresh', () => {
    const game = play(
      initialState(chapter1, 1),
      { type: 'select', tile: 'cookie' },
      { type: 'toggle', pos: floor },
      { type: 'moveCursor', dx: 1, dy: 0 },
    )
    const complete = play(game, { type: 'run' }, win)

    expect(complete).toEqual({ ...game, mode: 'complete', outcome: 'win', stars: win.stars })
    expect(play(complete, { type: 'edit' })).toEqual(game)
    expect(canGoNext(chapter1, complete)).toBe(true)
    expect(play(complete, { type: 'next' })).toEqual(initialState(chapter1, 2))
  })

  it('goes to level select after the last level', () => {
    const complete = play(initialState(chapter1, 2), { type: 'run' }, win)

    expect(canGoNext(chapter1, complete)).toBe(false)
    expect(play(complete, { type: 'next' }).mode).toBe('select')
  })

  it('opens a fresh attempt from Levels, including a replay of the same level', () => {
    const edit = play(initialState(chapter1, 1), { type: 'place', pos: floor, tile: 'cookie' })
    const running = play(edit, { type: 'run' })
    const result = play(running, fail('stuck'))
    const complete = play(running, win)

    for (const game of [edit, result, complete]) {
      const select = play(game, { type: 'levels' })
      expect(select.mode).toBe('select')
      expect(play(select, { type: 'run' })).toBe(select)
      expect(play(select, { type: 'open', levelIndex: 1 })).toEqual(initialState(chapter1, 1))
    }
  })
})

describe('level cues', () => {
  it('keeps the first Run cue dismissed after Stop and Edit', () => {
    const [helloWorld, , shiny] = chapter1
    const first = initialState(chapter1)
    expect(cue(helloWorld, first)).toBe('run')

    const running = play(first, { type: 'run' })
    expect(cue(helloWorld, play(running, { type: 'stop' }))).toBeUndefined()
    const result = play(running, win)
    expect(cue(helloWorld, result)).toBeUndefined()
    expect(cue(helloWorld, play(result, { type: 'edit' }))).toBeUndefined()

    expect(cue(shiny, initialState(chapter1, 2))).toBeUndefined()
  })

  it('keeps the drag cue while aiming and clears it after a successful placement', () => {
    const detour = chapter1[1]
    const aiming = play(
      initialState(chapter1, 1),
      { type: 'select', tile: 'cookie' },
      { type: 'moveCursor', dx: 1, dy: -1 },
      { type: 'place', tile: 'cookie', pos: detour.goal },
    )
    expect(cue(detour, aiming)).toBe('drag')

    const placed = play(aiming, { type: 'toggleCursor' })
    expect(cue(detour, placed)).toBeUndefined()
  })
})
