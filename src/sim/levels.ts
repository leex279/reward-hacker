import helloWorld from '../../config/levels/ch1-01.json'
import detour from '../../config/levels/ch1-02.json'
import shiny from '../../config/levels/ch1-03.json'
import rightAngle from '../../config/levels/ch1-04.json'
import tieBreak from '../../config/levels/ch1-05.json'
import doubleBend from '../../config/levels/ch1-06.json'
import coinChain from '../../config/levels/ch1-07.json'
import flagFirst from '../../config/levels/ch1-08.json'
import aroundTheWall from '../../config/levels/ch2-01.json'
import doNotEnter from '../../config/levels/ch2-02.json'
import longWayRound from '../../config/levels/ch2-03.json'
import upFirst from '../../config/levels/ch2-04.json'
import twoDetours from '../../config/levels/ch2-05.json'
import outOfReach from '../../config/levels/ch2-06.json'
import shortcuts from '../../config/levels/ch2-07.json'
import biggerBite from '../../config/levels/ch3-01.json'
import coinLoop from '../../config/levels/ch3-02.json'
import fenceItOff from '../../config/levels/ch3-03.json'
import pastTheFlag from '../../config/levels/ch3-04.json'
import fragileShortcut from '../../config/levels/ch3-05.json'
import { parseLevel, type Level } from './level'
import type { RobotId } from './robots'

export { tuning } from './tuning'

export type Chapter = {
  readonly id: 'ch1' | 'ch2' | 'ch3'
  readonly levels: readonly Level[]
}

function chapter<const Sources extends readonly unknown[]>(id: Chapter['id'], robot: RobotId, sources: Sources) {
  const levels = sources.map((source) => parseLevel(source, robot)) as { readonly [Index in keyof Sources]: Level }
  return { id, levels }
}

const first = chapter('ch1', 'greedy', [helloWorld, detour, shiny, rightAngle, tieBreak, doubleBend, coinChain, flagFirst])
const second = chapter('ch2', 'pathfinder', [aroundTheWall, doNotEnter, longWayRound, upFirst, twoDetours, outOfReach, shortcuts])
const third = chapter('ch3', 'maximizer', [biggerBite, coinLoop, fenceItOff, pastTheFlag, fragileShortcut])

export const chapter1 = first.levels
export const chapter2 = second.levels
export const chapter3 = third.levels

export const chapters: readonly Chapter[] = [
  first, second, third,
]

export const levels: readonly Level[] = chapters.flatMap((chapter) => chapter.levels)
