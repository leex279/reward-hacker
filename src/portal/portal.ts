import type { Chapter } from '../sim/levels'

/** Natural break points from spec §9. Adapters start their work and return immediately. */
export type Portal = {
  /** The solved level when its result opens Levels. */
  levelComplete(levelId: string): void
  /** The newly cleared chapter when the player opens its successor. */
  chapterComplete(chapterId: Chapter['id']): void
}

export const nullPortal: Portal = { levelComplete() {}, chapterComplete() {} }

/** A portal build selects its SDK adapter here. */
export const portal: Portal = nullPortal
