import data from '../../config/copy.json'
import type { Outcome } from '../sim/state'

export const copy = data satisfies {
  outcomes: Record<Outcome, string>
  damage: Record<'one' | 'many', string>
  actions: Record<'run' | 'stop' | 'step' | 'edit' | 'next' | 'speed1' | 'speed2' | 'levels' | 'mute', string>
  soundOff: string
  chapter: string
  stars: string
  skins: Record<'label' | 'cost' | 'locked', string>
}

export function damageLine(damage: number): string {
  if (damage === 0) return ''
  if (damage === 1) return copy.damage.one
  return copy.damage.many.replace('{n}', String(damage))
}
