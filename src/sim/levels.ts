import helloWorld from '../../config/levels/ch1-01.json'
import detour from '../../config/levels/ch1-02.json'
import shiny from '../../config/levels/ch1-03.json'
import { parseLevel, type Level } from './level'

export { tuning } from './tuning'

export const chapter1 = [parseLevel(helloWorld), parseLevel(detour), parseLevel(shiny)] as const

export type Chapter = {
  readonly id: 'ch1' | 'ch2'
  readonly levels: readonly Level[]
}

export const chapters: readonly Chapter[] = [
  { id: 'ch1', levels: chapter1 },
  { id: 'ch2', levels: [] },
]

export const levels: readonly Level[] = chapters.flatMap((chapter) => chapter.levels)
