import type { skins } from '../save/skins'
import type { RobotId } from '../sim/robots'
import type { RewardKind, Terrain } from '../sim/tiles'

type VersionSprite = `version-${RobotId}`
export type SpriteId = Exclude<Terrain, 'floor'> | RewardKind | (typeof skins)[number]['glyph'] | VersionSprite | 'hand'

const artwork = import.meta.glob<string>('./sprites/*.svg', { eager: true, query: '?raw', import: 'default' })
const urls = new Map(Object.entries(artwork).map(([file, svg]) => [
  file.slice('./sprites/'.length, -'.svg'.length),
  `data:image/svg+xml,${encodeURIComponent(svg)}`,
]))

export function spriteUrl(id: string): string {
  if (id === '') return ''
  const url = urls.get(id)
  if (url === undefined) throw new Error(`Unknown sprite: ${id}`)
  return url
}

export function robotSprites(skin: string, robot: RobotId): [mark: VersionSprite, body: string] {
  return [`version-${robot}`, skin]
}

export function paintSprite(
  element: HTMLElement,
  ids: string | readonly string[],
  property = '--sprite',
): void {
  const layers = (typeof ids === 'string' ? [ids] : ids).filter((id) => id !== '')
  if (layers.length === 0) {
    element.style.removeProperty(property)
    return
  }
  element.style.setProperty(property, layers.map((id) => `url("${spriteUrl(id)}")`).join(', '))
}

export async function loadSpriteImages(ids: readonly string[]): Promise<Map<string, HTMLImageElement>> {
  const entries = await Promise.all([...new Set(ids)].filter((id) => id !== '').map(async (id) => {
    const image = new Image()
    image.src = spriteUrl(id)
    await image.decode()
    return [id, image] as const
  }))
  return new Map(entries)
}
