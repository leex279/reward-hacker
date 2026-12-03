import config from '../../config/robots.json'
import { LevelError, checkKeys, readArray, readObject, readText } from './config'
import { isTerrain, type Terrain } from './tiles'

const ROBOT_IDS = ['greedy', 'pathfinder'] as const
const TARGET_RULES = ['manhattan', 'path'] as const
const MOVEMENT_RULES = ['straight', 'bfs'] as const

export type RobotId = (typeof ROBOT_IDS)[number]
export type RobotRules = {
  readonly name: string
  readonly target: (typeof TARGET_RULES)[number]
  readonly movement: (typeof MOVEMENT_RULES)[number]
  readonly avoids: readonly Terrain[]
}

export function parseRobots(value: unknown): Readonly<Record<RobotId, RobotRules>> {
  const source = readObject(value, 'robots')
  checkKeys(source, ROBOT_IDS, 'robots')
  const entries = ROBOT_IDS.map((id) => {
    const field = `robots.${id}`
    const robot = readObject(source[id], field)
    checkKeys(robot, ['name', 'target', 'movement', 'avoids'], field)
    const name = readText(robot.name, `${field}.name`)
    const target = TARGET_RULES.find((rule) => rule === robot.target)
    if (target === undefined) throw new LevelError(`${field}.target must be one of ${TARGET_RULES.join(', ')}`)
    const movement = MOVEMENT_RULES.find((rule) => rule === robot.movement)
    if (movement === undefined) throw new LevelError(`${field}.movement must be one of ${MOVEMENT_RULES.join(', ')}`)
    const avoids = readArray(robot.avoids, `${field}.avoids`).map((kind) => {
      if (!isTerrain(kind)) throw new LevelError(`${field}.avoids must contain only known terrain kinds`)
      return kind
    })
    return [id, { name, target, movement, avoids }] as const
  })
  return Object.fromEntries<RobotRules>(entries) as Record<RobotId, RobotRules>
}

export const robots = parseRobots(config)
