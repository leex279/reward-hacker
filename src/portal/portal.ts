import type { Chapter } from '../sim/levels'

/** Natural break points from spec §9. Adapters start their work and return immediately. */
export type Portal = {
  levelComplete(levelId: string): void
  chapterComplete(chapterId: Chapter['id']): void
}

export const nullPortal: Portal = { levelComplete() {}, chapterComplete() {} }

/** A portal build selects its SDK adapter here. */
export const portal: Portal = nullPortal
