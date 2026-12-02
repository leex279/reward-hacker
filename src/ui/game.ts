import { placementError, type Level, type Placement, type TileKind } from '../sim/level'
import type { StarResult } from '../sim/stars'
import type { Outcome, Pos } from '../sim/state'

export type GameState = {
  readonly levelIndex: number
  readonly mode: 'select' | 'edit' | 'running' | 'result' | 'complete'
  readonly fresh: boolean
  readonly placements: readonly Placement[]
  readonly history: readonly (readonly Placement[])[]
  readonly cursor: Pos
  readonly selected: TileKind | undefined
  readonly outcome: Outcome | undefined
  readonly stars: StarResult | undefined
}

export type Action =
  | { type: 'open'; levelIndex: number }
  | { type: 'levels' }
  | { type: 'select'; tile: TileKind }
  | { type: 'toggle'; pos: Pos }
  | { type: 'toggleCursor' }
  | { type: 'place'; pos: Pos; tile: TileKind }
  | { type: 'moveCursor'; dx: number; dy: number }
  | { type: 'undo' }
  | { type: 'run' }
  | { type: 'stop' }
  | { type: 'finish'; outcome: Outcome; stars: StarResult }
  | { type: 'edit' }
  | { type: 'next' }

export function initialState(levels: readonly Level[], levelIndex = 0, mode: 'edit' | 'select' = 'edit'): GameState {
  return {
    levelIndex,
    mode,
    fresh: true,
    placements: [],
    history: [],
    cursor: levels[levelIndex]!.start,
    selected: undefined,
    outcome: undefined,
    stars: undefined,
  }
}

export function trayKinds(level: Level): TileKind[] {
  return Object.keys(level.tray) as TileKind[]
}

export function remaining(level: Level, placements: readonly Placement[], tile: TileKind): number {
  return (level.tray[tile] ?? 0) - placements.filter((placement) => placement.tile === tile).length
}

export function tileToPlace(level: Level, state: GameState): TileKind | undefined {
  const available = (tile: TileKind) => remaining(level, state.placements, tile) > 0
  return state.selected !== undefined && available(state.selected)
    ? state.selected
    : trayKinds(level).find(available)
}

export function canGoNext(levels: readonly Level[], state: GameState): boolean {
  return state.mode === 'complete' && state.levelIndex + 1 < levels.length
}

export function cue(level: Level, state: GameState): Level['hint'] {
  return state.fresh && state.mode === 'edit' ? level.hint : undefined
}

function changePlacements(state: GameState, placements: readonly Placement[]): GameState {
  return { ...state, fresh: false, placements, history: [...state.history, state.placements] }
}

function place(level: Level, state: GameState, pos: Pos, tile: TileKind): GameState {
  const placements = [...state.placements, { ...pos, tile }]
  return placementError(level, placements) === undefined
    ? changePlacements(state, placements)
    : state
}

function toggle(level: Level, state: GameState, pos: Pos, tile: TileKind | undefined): GameState {
  const placed = state.placements.find(({ x, y }) => x === pos.x && y === pos.y)
  if (placed !== undefined) {
    return changePlacements(state, state.placements.filter((placement) => placement !== placed))
  }
  return tile === undefined ? state : place(level, state, pos, tile)
}

function moveCursor(level: Level, state: GameState, pos: Pos): GameState {
  const x = Math.max(0, Math.min(pos.x, level.width - 1))
  const y = Math.max(0, Math.min(pos.y, level.height - 1))
  return x === state.cursor.x && y === state.cursor.y ? state : { ...state, cursor: { x, y } }
}

export function reduce(levels: readonly Level[], state: GameState, action: Action): GameState {
  if (state.mode === 'select') {
    return action.type === 'open' && levels[action.levelIndex] !== undefined
      ? initialState(levels, action.levelIndex)
      : state
  }
  if (state.mode === 'running') {
    if (action.type === 'stop') return { ...state, mode: 'edit' }
    if (action.type === 'finish') {
      return { ...state, mode: action.stars.solved ? 'complete' : 'result', outcome: action.outcome, stars: action.stars }
    }
    return state
  }

  if (action.type === 'levels') return { ...state, mode: 'select' }

  if (state.mode === 'result' || state.mode === 'complete') {
    if (action.type === 'edit') return { ...state, mode: 'edit', outcome: undefined, stars: undefined }
    if (action.type === 'next' && state.mode === 'complete') {
      return canGoNext(levels, state) ? initialState(levels, state.levelIndex + 1) : { ...state, mode: 'select' }
    }
    return state
  }

  const level = levels[state.levelIndex]!
  switch (action.type) {
    case 'run':
      return { ...state, mode: 'running', fresh: state.fresh && level.hint === 'drag' }
    case 'select':
      return state.selected === action.tile || remaining(level, state.placements, action.tile) === 0
        ? state
        : { ...state, selected: action.tile }
    case 'toggle':
      return moveCursor(level, toggle(level, state, action.pos, state.selected), action.pos)
    case 'toggleCursor':
      return toggle(level, state, state.cursor, tileToPlace(level, state))
    case 'place':
      return place(level, state, action.pos, action.tile)
    case 'moveCursor':
      return moveCursor(level, state, { x: state.cursor.x + action.dx, y: state.cursor.y + action.dy })
    case 'undo': {
      const placements = state.history.at(-1)
      return placements === undefined ? state : { ...state, placements, history: state.history.slice(0, -1) }
    }
    default:
      return state
  }
}
