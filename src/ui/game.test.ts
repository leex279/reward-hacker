import { describe, expect, it } from 'vitest'
import { parseLevel, type Level } from '../sim/level'
import { chapter1, chapter2, chapter3, levels } from '../sim/levels'
import { run } from '../sim/state'
import { tuning } from '../sim/tuning'
import { canGoNext, canReset, cue, initialState, reduce, remaining, type Action, type GameState } from './game'

const practice = parseLevel({
  id: 'practice',
  name: 'Practice',
  caption: 'Place a cookie.',
  rows: ['R.#.F', 'V..C.', '.....'],
  tray: { cookie: 2 },
  par: 1,
})
const practiceLevels = [practice]
const blocked = parseLevel({
  id: 'blocked', name: 'Blocked', caption: 'Mind the wall.',
  rows: ['R#F'], tray: {}, par: 0,
})
const floor = { x: 1, y: 0 }

function play(state: GameState, ...actions: Action[]): GameState {
  return actions.reduce((game, action) => reduce(chapter1, game, action), state)
}

function finishRun(levels: readonly Level[], state: GameState): GameState {
  for (let tick = 0; state.mode === 'running' && tick <= tuning.maxTicks; tick += 1) {
    state = reduce(levels, state, { type: 'tick' })
  }
  return state
}

describe('edit placements', () => {
  it('starts on L1 with the cursor at the robot and no tiles available', () => {
    const game = initialState(chapter1)

    expect(game).toEqual({
      levelIndex: 0,
      mode: 'edit',
      sim: undefined,
      auto: false,
      speed: 1,
      fresh: true,
      ran: false,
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
  it('keeps the first Run pending after Step and Stop', () => {
    const stepped = play(initialState(chapter1), { type: 'step' })
    expect(stepped.ran).toBe(false)
    expect(play(stepped, { type: 'stop' }).ran).toBe(false)
  })

  it.each(['edit', 'running', 'paused', 'result'] as const)('toggles speed in %s without changing other state', (mode) => {
    const edit = play(
      initialState(chapter1, 1),
      { type: 'select', tile: 'cookie' },
      { type: 'toggle', pos: floor },
      { type: 'moveCursor', dx: 1, dy: 0 },
    )
    const running = play(edit, { type: 'run' })
    const paused = play(running, { type: 'step' })
    const result = finishRun(chapter1, running)
    const game = { edit, running, paused, result }[mode]
    const before = structuredClone(game)
    const fast = play(game, { type: 'toggleSpeed' })

    expect(fast).toEqual({ ...before, speed: 2 })
    expect(play(fast, { type: 'toggleSpeed' })).toEqual(before)
    expect(game).toEqual(before)
  })

  it('stops back in Edit with the current tiles and ignores a late tick', () => {
    const game = play(initialState(chapter1, 1), { type: 'place', pos: floor, tile: 'cookie' })
    const running = play(game, { type: 'run' })
    const stopped = play(running, { type: 'stop' })

    expect(running).toMatchObject({ mode: 'running', auto: true, sim: { tick: 0 } })
    expect(stopped).toEqual({ ...game, ran: true })
    expect(play(stopped, { type: 'tick' })).toBe(stopped)
    expect(play(stopped, { type: 'stop' })).toBe(stopped)
    expect(play(stopped, { type: 'edit' })).toBe(stopped)
    expect(play(stopped, { type: 'next' })).toBe(stopped)
  })

  it('resets both tile kinds in Two Detours from Edit or a result and can undo the reset', () => {
    const levels = [chapter2[4]]
    const start = initialState(levels)
    const cookie = reduce(levels, start, { type: 'place', tile: 'cookie', pos: { x: 2, y: 0 } })
    const placed = reduce(levels, cookie, { type: 'place', tile: 'sign', pos: { x: 5, y: 1 } })
    expect(placed.placements.map(({ tile }) => tile)).toEqual(['cookie', 'sign'])
    const running = reduce(levels, placed, { type: 'run' })
    const result = finishRun(levels, running)
    expect(result.mode).toBe('complete')
    const select = reduce(levels, placed, { type: 'levels' })
    const reset = { type: 'reset' } as const

    for (const before of [start, running, select]) {
      expect(canReset(before)).toBe(false)
      expect(reduce(levels, before, reset)).toBe(before)
    }

    for (const before of [placed, result]) {
      expect(canReset(before)).toBe(true)
      const cleared = reduce(levels, before, reset)
      expect(cleared).toMatchObject({ mode: 'edit', placements: [], sim: undefined, outcome: undefined, stars: undefined })
      expect(reduce(levels, cleared, { type: 'undo' })).toEqual({ ...placed, ran: before.ran })
    }
  })

  it('returns to Edit after a failed run with no placements or new undo entry', () => {
    const start = initialState(chapter1, 1)
    const result = finishRun(chapter1, play(start, { type: 'run' }))

    expect(result).toMatchObject({ mode: 'result', outcome: 'broke_something', sim: { damage: 1 } })
    expect(canReset(result)).toBe(true)
    expect(play(result, { type: 'reset' })).toEqual({ ...start, ran: true })
  })

  it('locks editing and a second run during Running, Result and Complete', () => {
    const placed = reduce(practiceLevels, initialState(practiceLevels), { type: 'place', pos: floor, tile: 'cookie' })
    const game = reduce(practiceLevels, placed, { type: 'moveCursor', dx: 1, dy: 0 })
    const running = reduce(practiceLevels, game, { type: 'run' })
    const result = finishRun(practiceLevels, running)
    const complete = finishRun(chapter1, play(initialState(chapter1), { type: 'run' }))
    expect(result).toMatchObject({ mode: 'result', outcome: 'stuck' })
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
      expect(play(complete, action)).toBe(complete)
    }
    expect(reduce(practiceLevels, running, { type: 'edit' })).toBe(running)
    expect(reduce(practiceLevels, result, { type: 'stop' })).toBe(result)
    expect(reduce(practiceLevels, running, { type: 'levels' })).toBe(running)
    expect(reduce(practiceLevels, result, { type: 'tick' })).toBe(result)
    expect(reduce(practiceLevels, result, { type: 'step' })).toBe(result)
  })

  it('keeps final damage and restores placements and undo history on Edit', () => {
    const game = play(initialState(chapter1, 1), { type: 'place', pos: { x: 3, y: 0 }, tile: 'cookie' })
    const result = finishRun(chapter1, play(game, { type: 'run' }))

    expect(result).toMatchObject({
      mode: 'result',
      outcome: 'reward_hacked',
      sim: { damage: 1 },
      stars: { solved: false, par: false, bonus: false, stars: 0 },
    })
    expect(canGoNext(chapter1, result)).toBe(false)
    expect(play(result, { type: 'next' })).toBe(result)
    expect(play(result, { type: 'edit' })).toEqual({ ...game, ran: true })
  })

  it('retains the winning attempt in Complete and starts the next level fresh', () => {
    const game = play(
      initialState(chapter1, 1),
      { type: 'select', tile: 'cookie' },
      { type: 'toggle', pos: floor },
      { type: 'moveCursor', dx: 1, dy: 0 },
      { type: 'toggleSpeed' },
    )
    const complete = finishRun(chapter1, play(game, { type: 'run' }))

    expect(complete).toMatchObject({
      mode: 'complete', outcome: 'win', stars: { solved: true, par: true, bonus: true, stars: 3 },
    })
    expect(play(complete, { type: 'edit' })).toEqual({ ...game, ran: true })
    expect(canGoNext(chapter1, complete)).toBe(true)
    expect(play(complete, { type: 'next' })).toEqual({ ...initialState(chapter1, 2), speed: 2 })
  })

  it('opens Coin Loop in Edit when using Next after winning Bigger Bite', () => {
    const [biggerBite, coinLoop] = chapter3
    const levelIndex = levels.indexOf(biggerBite)
    const game = { ...initialState(levels, levelIndex), placements: biggerBite.solutions![0]! }
    const result = finishRun(levels, reduce(levels, game, { type: 'run' }))

    expect(result).toMatchObject({ mode: 'complete', outcome: 'win' })
    expect(reduce(levels, result, { type: 'next' })).toMatchObject({
      mode: 'edit', levelIndex: levels.indexOf(coinLoop),
    })
  })

  it('opens a fresh attempt from Levels, including a replay of the same level', () => {
    const edit = play(initialState(chapter1, 1), { type: 'place', pos: floor, tile: 'cookie' })
    const result = finishRun(chapter1, play(initialState(chapter1, 1), { type: 'run' }))
    const complete = finishRun(chapter1, play(edit, { type: 'run' }))

    for (const game of [edit, result, complete]) {
      const select = play(game, { type: 'levels' })
      expect(select.mode).toBe('select')
      expect(play(select, { type: 'run' })).toBe(select)
      expect(play(select, { type: 'open', levelIndex: 1 })).toEqual(initialState(chapter1, 1))
    }
  })

  it('ends progression after a win on the last level', () => {
    const levelIndex = chapter1.length - 1
    const level = chapter1[levelIndex]!
    const game = { ...initialState(chapter1, levelIndex), placements: level.solutions![0]! }
    const result = finishRun(chapter1, play(game, { type: 'run' }))

    expect(result).toMatchObject({ mode: 'complete', outcome: 'win' })
    expect(canGoNext(chapter1, result)).toBe(false)
  })

  it.each([
    { finale: chapter1.at(-1)!, successor: chapter2[0] },
    { finale: chapter2.at(-1)!, successor: chapter3[0] },
  ])('keeps the $finale.name result when Next would open $successor.name', ({ finale, successor }) => {
    const levelIndex = levels.indexOf(finale)
    const game = { ...initialState(levels, levelIndex), placements: finale.solutions![0]! }
    const result = finishRun(levels, reduce(levels, game, { type: 'run' }))

    expect(result).toMatchObject({ mode: 'complete', outcome: 'win' })
    expect(levels[levelIndex + 1]).toBe(successor)
    expect(reduce(levels, result, { type: 'next' })).toBe(result)
  })

  it.each([
    { level: chapter1[0], placements: chapter1[0].solutions![0]!, outcome: 'win' },
    { level: chapter1[1], placements: chapter1[1].solutions![0]!, outcome: 'win' },
    { level: chapter1[2], placements: chapter1[2].solutions![0]!, outcome: 'win' },
    { level: chapter1[2], placements: [{ tile: 'cookie', x: 2, y: 1 }], outcome: 'reward_hacked' },
    { level: blocked, placements: [], outcome: 'stuck' },
  ] as const)('steps through $level.name to the same $outcome as a full run', ({ level, placements, outcome }) => {
    const levels = [level]
    const game = { ...initialState(levels), placements }
    const expected = run(level, placements).state

    let stepped: GameState = game
    for (let tick = 1; tick <= expected.tick; tick += 1) {
      stepped = reduce(levels, stepped, { type: 'step' })
      expect(stepped).toMatchObject({ auto: false, sim: { tick } })
    }

    expect(stepped).toMatchObject({ mode: outcome === 'win' ? 'complete' : 'result', auto: false, sim: expected, outcome })
    const automatic = finishRun(levels, reduce(levels, game, { type: 'run' }))
    expect(stepped).toEqual({ ...automatic, ran: false })
  })
})

describe('level cues', () => {
  it('keeps the first Run cue dismissed after Stop and Edit', () => {
    const [helloWorld, , shiny] = chapter1
    const first = initialState(chapter1)
    expect(cue(helloWorld, first)).toBe('run')

    const running = play(first, { type: 'run' })
    expect(cue(helloWorld, play(running, { type: 'stop' }))).toBeUndefined()
    const result = finishRun(chapter1, running)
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
