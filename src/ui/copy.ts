import data from '../../config/copy.json'
import type { Level, TileKind } from '../sim/level'
import type { Chapter } from '../sim/levels'
import type { RobotId } from '../sim/robots'
import type { Outcome, SimState } from '../sim/state'
import { tiles } from '../sim/tiles'

type CountCopy = Record<'one' | 'many', string>
type OutcomeCopyKey = Outcome | 'no_route'

type Copy = {
  outcomes: Record<OutcomeCopyKey, string>
  damage: CountCopy
  share: { outcomes: Record<OutcomeCopyKey, string>; vases: CountCopy; points: CountCopy }
  actions: Record<
    'run' | 'hint' | 'reveal' | 'stop' | 'step' | 'edit' | 'reset' | 'next' | 'speed1' | 'speed2' | 'levels' | 'mute' |
    'share' | 'sharePreparing' | 'shareReady' | 'shareRetry',
    string
  >
  hints: {
    solvable: string
    robots: Record<RobotId, string>
    cells: Record<'place' | 'replace' | 'remove', string>
    clear: string
    revealed: string
  }
  soundOff: string
  levelsTitle: string
  levelTitle: string
  newRule: string
  chapters: Record<Chapter['id'], { title: string; teaser?: string; rule: string }>
  chapterCleared: string
  locked: string
  stars: string
  bonus: string
  tiles: Record<TileKind, string>
  tileValue: string
  boardHints: Record<'target' | 'intent' | 'step', string>
  skins: Record<'label' | 'cost' | 'locked', string>
}

export const copy: Copy = data satisfies Copy

function countText(templates: CountCopy, count: number): string {
  return templates[count === 1 ? 'one' : 'many'].replace('{n}', String(count))
}

export function damageLine(damage: number): string {
  return damage === 0 ? '' : countText(copy.damage, damage)
}

export function bonusLine(caption: string): string {
  return copy.bonus.replace('{caption}', () => caption)
}

export function tileLabel(tile: TileKind): string {
  const name = copy.tiles[tile]
  const { value } = tiles[tile]
  return value === undefined ? name : copy.tileValue.replace('{value}', String(value)).replace('{name}', () => name)
}

export function levelHeading(chapters: readonly Chapter[], level: Level): { title: string; rule: string; newRule: boolean } {
  const chapterIndex = chapters.findIndex((chapter) => chapter.levels.includes(level))
  const chapter = chapters[chapterIndex]!
  const number = chapter.levels.indexOf(level) + 1
  const title = copy.levelTitle
    .replace('{chapter}', () => String(chapterIndex + 1))
    .replace('{level}', () => String(number))
    .replace('{name}', () => level.name)
  return { title, rule: copy.chapters[chapter.id].rule, newRule: chapterIndex > 0 && number === 1 }
}

function outcomeCopyKey({ events }: SimState, outcome: Outcome): OutcomeCopyKey {
  return outcome === 'stuck' && !events.some(({ type }) => type === 'bumped') ? 'no_route' : outcome
}

export function outcomeLine(state: SimState, outcome: Outcome): string {
  return copy.outcomes[outcomeCopyKey(state, outcome)]
}

export function shareCaption(state: SimState, outcome: Outcome): string {
  const { outcomes, vases, points } = copy.share
  return outcomes[outcomeCopyKey(state, outcome)]
    .replace('{vases}', countText(vases, state.damage))
    .replace('{score}', countText(points, state.score))
}
