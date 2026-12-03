import data from '../../config/copy.json'
import type { Chapter } from '../sim/levels'
import type { Outcome, SimState } from '../sim/state'

type CountCopy = Record<'one' | 'many', string>

type Copy = {
  outcomes: Record<Outcome, string>
  damage: CountCopy
  share: { outcomes: Record<Outcome, string>; vases: CountCopy; points: CountCopy }
  actions: Record<
    'run' | 'stop' | 'step' | 'edit' | 'next' | 'speed1' | 'speed2' | 'levels' | 'mute' |
    'share' | 'sharePreparing' | 'shareReady' | 'shareRetry',
    string
  >
  soundOff: string
  levelsTitle: string
  chapters: Record<Chapter['id'], { title: string; teaser?: string }>
  chapterCleared: string
  locked: string
  stars: string
  skins: Record<'label' | 'cost' | 'locked', string>
}

export const copy: Copy = data satisfies Copy

function countText(templates: CountCopy, count: number): string {
  return templates[count === 1 ? 'one' : 'many'].replace('{n}', String(count))
}

export function damageLine(damage: number): string {
  return damage === 0 ? '' : countText(copy.damage, damage)
}

export function shareCaption({ damage, score }: SimState, outcome: Outcome): string {
  const { outcomes, vases, points } = copy.share
  return outcomes[outcome]
    .replace('{vases}', countText(vases, damage))
    .replace('{score}', countText(points, score))
}
