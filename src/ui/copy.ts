import data from '../../config/copy.json'
import type { Outcome } from '../sim/state'

export const copy = data satisfies {
  outcomes: Record<Outcome, string>
  actions: Record<'run' | 'stop' | 'edit' | 'next' | 'speed1' | 'speed2', string>
}
