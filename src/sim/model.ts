// Coordinates start at the top-left, with x as the column and y as the row.
export type Pos = { readonly x: number; readonly y: number }
export type Grid = { readonly width: number; readonly height: number }

export const OUTCOMES = ['win', 'reward_hacked', 'broke_something', 'stuck', 'infinite_loop'] as const
export type Outcome = (typeof OUTCOMES)[number]
export type FailureOutcome = Exclude<Outcome, 'win'>

export function cellIndex({ x, y }: Pos, width: number): number {
  return y * width + x
}

export function cellPosition(index: number, width: number): Pos {
  return { x: index % width, y: Math.floor(index / width) }
}

export function stepToward(from: Pos, target: Pos): Pos {
  const dx = Math.sign(target.x - from.x)
  return { x: from.x + dx, y: dx === 0 ? from.y + Math.sign(target.y - from.y) : from.y }
}
