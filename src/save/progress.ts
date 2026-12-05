import type { Chapter } from '../sim/levels'
import type { HintProgress, SaveData } from './save'

export const noHint: HintProgress = { nudges: 0, tiles: [] }

export function hintProgress(save: SaveData, levelId: string): HintProgress {
  return save.fails?.[levelId]?.hint ?? noHint
}

export function failedRuns(save: SaveData, levelId: string): number {
  const { total = 0, atLastSolve = 0 } = save.fails?.[levelId] ?? {}
  return total - atLastSolve
}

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
