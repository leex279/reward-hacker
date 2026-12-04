import type { SaveData } from './save'

export const STARS_PER_SKIN = 15
export const defaultSkin = { id: 'classic', name: 'Classic', glyph: 'robot-classic', requiredStars: 0 } as const

export const skins = [
  defaultSkin,
  ...([
    { id: 'alien', name: 'Alien', glyph: 'robot-alien' },
    { id: 'ghost', name: 'Ghost', glyph: 'robot-ghost' },
  ] as const).map((skin, index) => ({ ...skin, requiredStars: (index + 1) * STARS_PER_SKIN })),
]

export function totalStars(stars: SaveData['stars']): number {
  return Object.values(stars).reduce<number>((total, count) => total + count, 0)
}

export function unlockedSkins(total: number) {
  return skins.filter(({ requiredStars }) => total >= requiredStars)
}

export function nextSkin(total: number) {
  return skins.find(({ requiredStars }) => total < requiredStars)
}

export function activeSkin(save: SaveData) {
  return unlockedSkins(totalStars(save.stars)).find(({ id }) => id === save.settings.skin) ?? defaultSkin
}
