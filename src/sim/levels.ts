import helloWorld from '../../config/levels/ch1-01.json'
import detour from '../../config/levels/ch1-02.json'
import shiny from '../../config/levels/ch1-03.json'
import { parseLevel, type Level } from './level'

export { tuning } from './tuning'

export const chapter1 = [parseLevel(helloWorld), parseLevel(detour), parseLevel(shiny)] as const

export const levels: readonly Level[] = [...chapter1]
