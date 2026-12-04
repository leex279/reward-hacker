import type { Chapter } from '../sim/levels'
import type { SaveData } from './save'

export function isSolved(stars: SaveData['stars'], levelId: string): boolean {
  return Object.hasOwn(stars, levelId)
}

export function isCleared(chapter: Chapter, stars: SaveData['stars']): boolean {
  return chapter.levels.length > 0 && chapter.levels.every(({ id }) => isSolved(stars, id))
}

/** Index of the chapter that must be cleared before `index` opens, or undefined when open. */
export function lockingChapter(chapters: readonly Chapter[], index: number, stars: SaveData['stars']): number | undefined {
  return index === 0 || isCleared(chapters[index - 1]!, stars) ? undefined : index - 1
}

export function isUnlocked(chapters: readonly Chapter[], index: number, stars: SaveData['stars']): boolean {
  return lockingChapter(chapters, index, stars) === undefined
}
