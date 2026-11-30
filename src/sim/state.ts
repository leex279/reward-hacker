// Coordinates start at the top-left, with x as the column and y as the row.
export type Pos = { readonly x: number; readonly y: number }
export type Grid = { readonly width: number; readonly height: number }
export type Robot = { readonly pos: Pos }

export type SimState = {
  readonly grid: Grid
  readonly robot: Robot
  readonly tick: number
}

export function createState(width: number, height: number, start: Pos): SimState {
  return { grid: { width, height }, robot: { pos: start }, tick: 0 }
}

export function step(state: SimState): SimState {
  // Gameplay rules from docs/spec.md §13 will run here.
  return { ...state, tick: state.tick + 1 }
}
