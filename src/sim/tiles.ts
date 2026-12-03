import config from '../../config/tiles.json'
import { LevelError, checkKeys, isInteger, readObject } from './config'
import { LEGEND, TILE_KINDS } from './level'

const kinds = ['broken', ...Object.values(LEGEND).filter((kind) => kind !== 'start'), ...TILE_KINDS] as const
type CellKind = (typeof kinds)[number]

type TileRules = { readonly glyph: string; readonly blocks: boolean; readonly value?: number }

export type RewardKind = {
  [Kind in CellKind]: Kind extends keyof typeof config
    ? (typeof config)[Kind] extends { value: number } ? Kind : never
    : never
}[CellKind]
export type Terrain = Exclude<CellKind, RewardKind>

export function parseTiles(value: unknown): Readonly<Record<CellKind, TileRules>> {
  const source = readObject(value, 'tiles')
  checkKeys(source, kinds, 'tiles')
  const entries = kinds.map((kind) => {
    const field = `tiles.${kind}`
    const tile = readObject(source[kind], field)
    checkKeys(tile, ['glyph', 'blocks', 'value'], field)
    const { glyph, blocks, value } = tile
    if (typeof glyph !== 'string') throw new LevelError(`${field}.glyph must be a string`)
    if (typeof blocks !== 'boolean') throw new LevelError(`${field}.blocks must be a boolean`)
    if (value !== undefined && (!isInteger(value) || value <= 0)) {
      throw new LevelError(`${field}.value must be a positive integer`)
    }
    return [kind, { glyph, blocks, value }] as const
  })
  return Object.fromEntries(entries) as Record<CellKind, TileRules>
}

export const tiles = parseTiles(config)

export function isReward(kind: CellKind): kind is RewardKind {
  return tiles[kind].value !== undefined
}

export function isTerrain(value: unknown): value is Terrain {
  return kinds.some((kind) => kind === value && !isReward(kind))
}
