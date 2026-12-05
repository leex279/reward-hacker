import data from '../../config/copy.json'
import type { SkinId } from '../save/skins'
import type { Level, TileKind } from '../sim/level'
import type { Chapter } from '../sim/levels'
import type { RobotId } from '../sim/robots'
import type { StarResult } from '../sim/stars'
import type { Outcome, SimState } from '../sim/state'
import { tiles } from '../sim/tiles'

type CountCopy = Record<'one' | 'many', string>
type OutcomeCopyKey = Outcome | 'no_route'

type Copy = {
  outcomes: Record<OutcomeCopyKey, string>
  explain: Record<OutcomeCopyKey, string>
  damage: CountCopy
  vases: CountCopy
  points: CountCopy
  share: { outcomes: Record<OutcomeCopyKey, string> }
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
  starCount: { text: string; label: string }
  newRule: string
  chapters: Record<Chapter['id'], { title: string; teaser?: string; rule: string }>
  chapterCleared: string
  locked: string
  stars: string
  starTotal: Record<'text' | 'label', string>
  starConditions: { solved: string; par: CountCopy; earned: string; missed: string }
  bonus: string
  tiles: Record<TileKind, string>
  tileValue: string
  boardHints: Record<'target' | 'intent' | 'step', string>
  skins: Record<'label' | 'cost' | 'locked', string> & { names: Record<SkinId, string>; next: CountCopy }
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

export type StarCondition = { label: string; earned: boolean }

export function starConditions(level: Level, stars: StarResult): StarCondition[] {
  const conditions = [
    { label: copy.starConditions.solved, earned: stars.solved },
    { label: countText(copy.starConditions.par, level.par), earned: stars.par },
  ]
  if (level.bonus !== undefined) {
    conditions.push({ label: bonusLine(level.bonus.caption), earned: stars.bonus })
  }
  return conditions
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

export function lockLine(chapterNumber: number): string {
  return copy.locked.replace('{n}', String(chapterNumber))
}

export function starTotalLine(total: number, max: number): string {
  return copy.starTotal.text.replace('{n}', String(total)).replace('{max}', String(max))
}

export function starTotalLabel(total: number, max: number): string {
  return copy.starTotal.label.replace('{n}', String(total)).replace('{max}', String(max))
}

export function skinProgressLine(remaining: number, skinId: SkinId): string {
  return countText(copy.skins.next, remaining).replace('{name}', () => copy.skins.names[skinId])
}

function outcomeCopyKey({ events }: SimState, outcome: Outcome): OutcomeCopyKey {
  return outcome === 'stuck' && !events.some(({ type }) => type === 'bumped') ? 'no_route' : outcome
}

export function outcomeLine(state: SimState, outcome: Outcome): string {
  return copy.outcomes[outcomeCopyKey(state, outcome)]
}

function outcomeText(template: string, { damage, score }: SimState): string {
  return template
    .replace('{vases}', countText(copy.vases, damage))
    .replace('{score}', countText(copy.points, score))
}

export function shareCaption(state: SimState, outcome: Outcome): string {
  return outcomeText(copy.share.outcomes[outcomeCopyKey(state, outcome)], state)
}

export function resultLines(state: SimState, outcome: Outcome): { explanation: string; damage: string } {
  const template = copy.explain[outcomeCopyKey(state, outcome)]
  return {
    explanation: outcomeText(template, state),
    damage: template.includes('{vases}') ? '' : damageLine(state.damage),
  }
}
