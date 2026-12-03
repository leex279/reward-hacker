import config from '../../config/tiles.json'
import { LevelError, checkKeys, isInteger, readObject } from './config'
import { LEGEND, TILE_KINDS } from './level'
import type { Pos } from './model'

const kinds = ['broken', ...Object.values(LEGEND).filter((kind) => kind !== 'start'), ...TILE_KINDS] as const
type CellKind = (typeof kinds)[number]

type TileRules = {
  /** Sprite id for the renderer. Floor uses an empty string. */
  readonly glyph: string
  readonly blocks: boolean
  readonly value?: number
  readonly respawn?: number
}

export type RewardKind = {
  [Kind in CellKind]: Kind extends keyof typeof config
    ? (typeof config)[Kind] extends { value: number } ? Kind : never
    : never
}[CellKind]
export type Terrain = Exclude<CellKind, RewardKind>
export type Reward = { readonly pos: Pos; readonly kind: RewardKind; readonly value: number }

export function parseTiles(value: unknown): Readonly<Record<CellKind, TileRules>> {
  const source = readObject(value, 'tiles')
  checkKeys(source, kinds, 'tiles')
  const entries = kinds.map((kind) => {
    const field = `tiles.${kind}`
    const tile = readObject(source[kind], field)
    checkKeys(tile, ['glyph', 'blocks', 'value', 'respawn'], field)
    const { glyph, blocks, value, respawn } = tile
    if (typeof glyph !== 'string') throw new LevelError(`${field}.glyph must be a string`)
    if (typeof blocks !== 'boolean') throw new LevelError(`${field}.blocks must be a boolean`)
    if (value !== undefined && (!isInteger(value) || value <= 0)) {
      throw new LevelError(`${field}.value must be a positive integer`)
    }
    if (respawn !== undefined && (!isInteger(respawn) || respawn <= 0)) {
      throw new LevelError(`${field}.respawn must be a positive integer`)
    }
    return [kind, { glyph, blocks, value, respawn }] as const
  })
  return Object.fromEntries(entries) as Record<CellKind, TileRules>
}

export const tiles = parseTiles(config)

export function rewardAt(pos: Pos, kind: RewardKind): Reward {
  return { pos, kind, value: tiles[kind].value! }
}

export function isReward(kind: CellKind): kind is RewardKind {
  return tiles[kind].value !== undefined
}

export function isTerrain(value: unknown): value is Terrain {
  return kinds.some((kind) => kind === value && !isReward(kind))
}
