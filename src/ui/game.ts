import { placementError, type Level, type Placement, type TileKind } from '../sim/level'
import { chapters, type Chapter } from '../sim/levels'
import { scoreRun, type StarResult } from '../sim/stars'
import { createState, step, type Outcome, type Pos, type SimState } from '../sim/state'

export type GameState = {
  readonly levelIndex: number
  readonly speed: 1 | 2
  readonly fresh: boolean
  readonly ran: boolean
  readonly placements: readonly Placement[]
  readonly history: readonly (readonly Placement[])[]
  readonly cursor: Pos
  readonly selected: TileKind | undefined
} & (
  | { readonly mode: 'edit' | 'select'; readonly sim: undefined; readonly auto: false; readonly outcome: undefined; readonly stars: undefined }
  | { readonly mode: 'running'; readonly sim: SimState; readonly auto: boolean; readonly outcome: undefined; readonly stars: undefined }
  | { readonly mode: 'result' | 'complete'; readonly sim: SimState; readonly auto: false; readonly outcome: Outcome; readonly stars: StarResult }
)

export type Action =
  | { type: 'open'; levelIndex: number }
  | { type: 'levels' }
  | { type: 'select'; tile: TileKind }
  | { type: 'toggle'; pos: Pos }
  | { type: 'toggleCursor' }
  | { type: 'place'; pos: Pos; tile: TileKind }
  | { type: 'moveCursor'; dx: number; dy: number }
  | { type: 'undo' }
  | { type: 'reset' }
  | { type: 'run' }
  | { type: 'step' }
  | { type: 'tick' }
  | { type: 'toggleSpeed' }
  | { type: 'stop' }
  | { type: 'edit' }
  | { type: 'next' }

export function initialState(levels: readonly Level[], levelIndex = 0, mode: 'edit' | 'select' = 'edit'): GameState {
  return {
    levelIndex,
    mode,
    sim: undefined,
    auto: false,
    speed: 1,
    fresh: true,
    ran: false,
    placements: [],
    history: [],
    cursor: levels[levelIndex]!.start,
    selected: undefined,
    outcome: undefined,
    stars: undefined,
  }
}

export function tickMs(base: number, state: GameState): number {
  return base / state.speed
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

function chapterOf(level: Level): Chapter | undefined {
  return chapters.find((chapter) => chapter.levels.includes(level))
}

export function canGoNext(levels: readonly Level[], state: GameState): boolean {
  const next = levels[state.levelIndex + 1]
  return state.mode === 'complete' && next !== undefined && chapterOf(levels[state.levelIndex]!) === chapterOf(next)
}

export function canReset(state: GameState): boolean {
  return state.outcome !== undefined || (state.mode === 'edit' && state.placements.length > 0)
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

function advance(level: Level, state: GameState, sim: SimState, auto: boolean): GameState {
  const next = sim.status === 'running' ? step(sim) : sim
  // Automatic playback holds the final pose for one interval.
  if (next.status !== 'running' && (!auto || sim.status !== 'running')) {
    const stars = scoreRun(level, state.placements)
    return { ...state, mode: stars.solved ? 'complete' : 'result', sim: next, auto: false, outcome: next.status, stars }
  }
  return { ...state, mode: 'running', sim: next, auto, outcome: undefined, stars: undefined }
}

export function reduce(levels: readonly Level[], state: GameState, action: Action): GameState {
  if (state.mode === 'select') {
    return action.type === 'open' && levels[action.levelIndex] !== undefined
      ? { ...initialState(levels, action.levelIndex), speed: state.speed }
      : state
  }
  if (action.type === 'toggleSpeed') return { ...state, speed: state.speed === 1 ? 2 : 1 }

  const level = levels[state.levelIndex]!
  if (state.mode === 'running') {
    if (action.type === 'stop') return { ...state, mode: 'edit', sim: undefined, auto: false }
    if (action.type === 'run') return state.auto ? state : { ...state, auto: true, ran: true }
    if (action.type === 'step' || (action.type === 'tick' && state.auto)) {
      return advance(level, state, state.sim, action.type === 'tick')
    }
    return state
  }

  if (action.type === 'levels') {
    return { ...state, mode: 'select', sim: undefined, outcome: undefined, stars: undefined }
  }

  if (state.outcome !== undefined) {
    if (action.type === 'edit' || action.type === 'reset') {
      const editing: GameState = { ...state, mode: 'edit', sim: undefined, outcome: undefined, stars: undefined }
      return action.type === 'reset' && canReset(editing) ? changePlacements(editing, []) : editing
    }
    if (action.type === 'next' && canGoNext(levels, state)) {
      return { ...initialState(levels, state.levelIndex + 1), speed: state.speed }
    }
    return state
  }

  switch (action.type) {
    case 'run':
    case 'step': {
      const sim = createState(level, state.placements)
      const fresh = state.fresh && level.hint === 'drag'
      return action.type === 'run'
        ? { ...state, fresh, mode: 'running', sim, auto: true, ran: true }
        : advance(level, { ...state, fresh }, sim, false)
    }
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
    case 'reset':
      return canReset(state) ? changePlacements(state, []) : state
    case 'undo': {
      const placements = state.history.at(-1)
      return placements === undefined ? state : { ...state, placements, history: state.history.slice(0, -1) }
    }
    default:
      return state
  }
}
