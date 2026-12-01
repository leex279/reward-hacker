import data from '../../config/copy.json'
import type { Outcome } from '../sim/state'

export const copy = data satisfies {
  outcomes: Record<Outcome, string>
  actions: Record<'run' | 'stop' | 'step' | 'edit' | 'next', string>
}
