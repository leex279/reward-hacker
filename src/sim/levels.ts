import helloWorld from '../../config/levels/ch1-01.json'
import detour from '../../config/levels/ch1-02.json'
import shiny from '../../config/levels/ch1-03.json'
import rightAngle from '../../config/levels/ch1-04.json'
import tieBreak from '../../config/levels/ch1-05.json'
import doubleBend from '../../config/levels/ch1-06.json'
import coinChain from '../../config/levels/ch1-07.json'
import flagFirst from '../../config/levels/ch1-08.json'
import { parseLevel, type Level } from './level'

export { tuning } from './tuning'

export const chapter1 = [
  parseLevel(helloWorld),
  parseLevel(detour),
  parseLevel(shiny),
  parseLevel(rightAngle),
  parseLevel(tieBreak),
  parseLevel(doubleBend),
  parseLevel(coinChain),
  parseLevel(flagFirst),
] as const

export const levels: readonly Level[] = [...chapter1]
