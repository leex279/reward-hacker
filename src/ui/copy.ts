import data from '../../config/copy.json'
import type { Chapter } from '../sim/levels'
import type { Outcome } from '../sim/state'

type Copy = {
  outcomes: Record<Outcome, string>
  damage: Record<'one' | 'many', string>
  actions: Record<'run' | 'stop' | 'step' | 'edit' | 'next' | 'speed1' | 'speed2' | 'levels' | 'mute', string>
  soundOff: string
  levelsTitle: string
  chapters: Record<Chapter['id'], { title: string; teaser?: string }>
  chapterCleared: string
  locked: string
  stars: string
}

export const copy: Copy = data satisfies Copy

export function damageLine(damage: number): string {
  if (damage === 0) return ''
  if (damage === 1) return copy.damage.one
  return copy.damage.many.replace('{n}', String(damage))
}
