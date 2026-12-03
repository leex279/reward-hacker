import { OUTCOMES, cellIndex, cellPosition, type FailureOutcome, type Grid, type Pos } from './model'

const LEGEND = { '.': 'floor', R: 'start', F: 'goal', '#': 'wall', V: 'vase', C: 'coin' } as const
const TILE_KINDS = ['cookie'] as const
const BONUS_KINDS = ['no_rewards_left', 'collect_coin'] as const
const HINT_KINDS = ['run', 'drag'] as const
const MAX_WIDTH = 9
const MAX_HEIGHT = 7
const MAX_CAPTION_WORDS = 8

export type LevelCell = (typeof LEGEND)[keyof typeof LEGEND]
export type TileKind = (typeof TILE_KINDS)[number]
export type Placement = Pos & { readonly tile: TileKind }
export type Tray = Readonly<Partial<Record<TileKind, number>>>
export type Bonus = { readonly kind: (typeof BONUS_KINDS)[number]; readonly caption: string }
export type Exploit = { readonly placements: readonly Placement[]; readonly outcome: FailureOutcome }

export type Level = Grid & {
  readonly id: string
  readonly name: string
  readonly caption: string
  readonly hint?: (typeof HINT_KINDS)[number]
  readonly cells: readonly LevelCell[]
  readonly start: Pos
  readonly goal: Pos
  readonly tray: Tray
  readonly par: number
  readonly bonus?: Bonus
  /** Accepted wins with the canonical one first. The solver checks them against the current board. */
  readonly solutions?: readonly (readonly Placement[])[]
  readonly exploits?: readonly Exploit[]
}

export type Tuning = { readonly maxTicks: number; readonly tickMs: number; readonly shareMaxBytes: number }

export class LevelError extends Error {
  override readonly name = 'LevelError'
}

type JsonObject = Record<string, unknown>
type PlacementBoard = Pick<Level, 'width' | 'height' | 'cells' | 'tray'>

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readObject(value: unknown, field: string): JsonObject {
  if (!isObject(value)) throw new LevelError(`${field} must be an object`)
  return value
}

function readArray(value: unknown, field: string): readonly unknown[] {
  if (!Array.isArray(value)) throw new LevelError(`${field} must be an array`)
  return value
}

function readText(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new LevelError(`${field} must be a non-empty string`)
  }
  return value
}

function unknownKey(object: JsonObject, keys: readonly string[]): string | undefined {
  return Object.keys(object).find((key) => !keys.includes(key))
}

function checkKeys(object: JsonObject, keys: readonly string[], field: string): void {
  const key = unknownKey(object, keys)
  if (key !== undefined) throw new LevelError(`${field}: unknown key "${key}"`)
}

function isInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value)
}

function isTileKind(value: unknown): value is TileKind {
  return TILE_KINDS.some((tile) => tile === value)
}

function placementShapeError(value: unknown): string | undefined {
  if (!isObject(value)) return 'must be an object'
  const { tile, x, y } = value
  if (!isTileKind(tile)) return 'must use a known tile kind'
  if (!isInteger(x) || !isInteger(y)) return 'coordinates must be integers'
  return undefined
}

export function placementError(level: PlacementBoard, placements: unknown): string | undefined {
  if (!Array.isArray(placements)) return 'placements must be an array'

  const occupied = new Set<number>()
  const used: Partial<Record<TileKind, number>> = {}
  for (const [index, placement] of placements.entries()) {
    const field = `placement ${index + 1}`
    const error = placementShapeError(placement)
    if (error !== undefined) return `${field} ${error}`

    const { tile, x, y } = placement as Placement
    const location = `${field} at (${x}, ${y})`
    if (x < 0 || x >= level.width || y < 0 || y >= level.height) {
      return `${location} is outside the grid`
    }

    const cell = cellIndex({ x, y }, level.width)
    if (level.cells[cell] !== 'floor') return `${location} must be on a floor cell`
    if (occupied.has(cell)) return `${location} overlaps another placement`

    const count = (used[tile] ?? 0) + 1
    if (count > (level.tray[tile] ?? 0)) return `${field} exceeds the ${tile} tray count`
    used[tile] = count
    occupied.add(cell)
  }
  return undefined
}

function readPlacements(value: unknown, field: string): readonly Placement[] {
  const placements = readArray(value, field)
  for (const [index, placement] of placements.entries()) {
    const error = placementShapeError(placement)
    if (error !== undefined) throw new LevelError(`${field}: placement ${index + 1} ${error}`)
  }
  return placements as readonly Placement[]
}

function landmark(cells: readonly LevelCell[], cell: 'start' | 'goal', width: number, id: string): Pos {
  const index = cells.indexOf(cell)
  if (index === -1 || index !== cells.lastIndexOf(cell)) {
    throw new LevelError(`${id}: expected exactly one ${cell} cell`)
  }
  return cellPosition(index, width)
}

function parseLayout(value: unknown, id: string) {
  const rawRows = readArray(value, `${id}: rows`)
  if (rawRows.length === 0 || rawRows.length > MAX_HEIGHT) {
    throw new LevelError(`${id}: expected 1 to ${MAX_HEIGHT} rows`)
  }
  const rows = Array.from(rawRows, (row, y) => {
    if (typeof row !== 'string') throw new LevelError(`${id}: row ${y + 1} must be a string`)
    return row
  })
  const width = rows[0]!.length
  if (width === 0 || width > MAX_WIDTH) {
    throw new LevelError(`${id}: expected 1 to ${MAX_WIDTH} cells per row`)
  }
  const cells = rows.flatMap((row, y) => {
    const field = `${id}: row ${y + 1}`
    if (row.length !== width) throw new LevelError(`${field} has ${row.length} cells, expected ${width}`)
    return Array.from(row, (symbol, x) => {
      const cell = LEGEND[symbol as keyof typeof LEGEND]
      if (cell === undefined) throw new LevelError(`${field}, column ${x + 1}: unknown cell "${symbol}"`)
      return cell
    })
  })
  return {
    width,
    height: rows.length,
    cells,
    start: landmark(cells, 'start', width, id),
    goal: landmark(cells, 'goal', width, id),
  }
}

function parseTray(value: unknown, field: string): Tray {
  const tray: Partial<Record<TileKind, number>> = {}
  for (const [tile, count] of Object.entries(readObject(value, field))) {
    if (!isTileKind(tile)) throw new LevelError(`${field}: unknown tile "${tile}"`)
    if (!isInteger(count) || count < 0) {
      throw new LevelError(`${field}.${tile} must be a non-negative integer`)
    }
    tray[tile] = count
  }
  return tray
}

function parseBonus(value: unknown, field: string): Bonus {
  const bonus = readObject(value, field)
  checkKeys(bonus, ['kind', 'caption'], field)
  const kind = BONUS_KINDS.find((candidate) => candidate === bonus.kind)
  if (kind === undefined) {
    throw new LevelError(`${field}.kind must be one of ${BONUS_KINDS.join(', ')}`)
  }
  return { kind, caption: readText(bonus.caption, `${field}.caption`) }
}

function parseSolutions(value: unknown, field: string): readonly (readonly Placement[])[] {
  const entries = readArray(value, field)
  if (entries.length === 0) throw new LevelError(`${field} must not be empty`)
  return Array.from(entries, (entry, index) => readPlacements(entry, `${field}[${index}]`))
}

function parseExploits(value: unknown, id: string): readonly Exploit[] {
  return Array.from(readArray(value, `${id}: exploits`), (entry, index) => {
    const field = `${id}: exploits[${index}]`
    const exploit = readObject(entry, field)
    checkKeys(exploit, ['placements', 'outcome'], field)
    const outcome = OUTCOMES.find((name) => name === exploit.outcome)
    if (outcome === undefined || outcome === 'win') {
      throw new LevelError(`${field}.outcome must be a failure outcome`)
    }
    return { placements: readPlacements(exploit.placements, `${field}.placements`), outcome }
  })
}

export function parseLevel(value: unknown): Level {
  const level = readObject(value, 'level')
  const id = readText(level.id, 'level id')
  checkKeys(level, ['id', 'name', 'caption', 'hint', 'rows', 'tray', 'par', 'bonus', 'solutions', 'exploits'], id)

  const name = readText(level.name, `${id}: name`)
  const caption = readText(level.caption, `${id}: caption`)
  if (caption.trim().split(/\s+/).length > MAX_CAPTION_WORDS) {
    throw new LevelError(`${id}: caption must be at most ${MAX_CAPTION_WORDS} words`)
  }

  const layout = parseLayout(level.rows, id)
  const tray = parseTray(level.tray, `${id}: tray`)
  const board = { ...layout, tray }
  const trayTotal = Object.values(tray).reduce((total, count) => total + count, 0)
  const { par, bonus, exploits } = level
  if (!isInteger(par) || par < 0 || par > trayTotal) {
    throw new LevelError(`${id}: par must be an integer from 0 to ${trayTotal}`)
  }

  const hint = HINT_KINDS.find((kind) => kind === level.hint)
  if (hint === undefined && level.hint !== undefined) {
    throw new LevelError(`${id}: hint must be one of ${HINT_KINDS.join(', ')}`)
  }
  const solutions = level.solutions === undefined ? undefined : parseSolutions(level.solutions, `${id}: solutions`)
  if (hint === 'drag' && !solutions?.[0]?.length) {
    throw new LevelError(`${id}: a drag hint requires a non-empty canonical solution`)
  }

  return {
    ...board,
    id,
    name,
    caption,
    hint,
    par,
    bonus: bonus === undefined ? undefined : parseBonus(bonus, `${id}: bonus`),
    solutions,
    exploits: exploits === undefined ? undefined : parseExploits(exploits, id),
  }
}

export function parseTuning(value: unknown): Tuning {
  const tuning = readObject(value, 'tuning')
  const { maxTicks, tickMs, shareMaxBytes } = tuning
  if (!isInteger(maxTicks) || maxTicks <= 0) throw new LevelError('tuning: maxTicks must be a positive integer')
  if (!isInteger(tickMs) || tickMs <= 0) throw new LevelError('tuning: tickMs must be a positive integer')
  if (!isInteger(shareMaxBytes) || shareMaxBytes <= 0) {
    throw new LevelError('tuning: shareMaxBytes must be a positive integer')
  }
  return { maxTicks, tickMs, shareMaxBytes }
}
