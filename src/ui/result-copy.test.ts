import { expect, it } from 'vitest'
import { levels } from '../sim/levels'
import { createState, OUTCOMES, type SimEvent } from '../sim/state'
import { copy, resultLines, starConditions } from './copy'

function expectShortLine(text: string): void {
  expect(text.trim().split(/\s+/).length, text).toBeLessThanOrEqual(8)
}

it.each([...OUTCOMES, 'no_route'] as const)('ships the counts for %s within eight words', (key) => {
  const template = copy.explain[key]
  const mentionsVases = key === 'reward_hacked' || key === 'broke_something'
  expect(template).toContain('{score}')
  if (mentionsVases) expect(template).toContain('{vases}')

  const outcome = key === 'no_route' ? 'stuck' : key
  const bump: SimEvent = { type: 'bumped', tick: 1, from: { x: 0, y: 0 }, at: { x: 1, y: 0 }, target: { x: 2, y: 0 } }
  const state = { ...createState(levels[0]!, []), status: outcome, events: key === 'stuck' ? [bump] : [] }
  for (const [score, damage] of [[1, 23], [12, 1], [1, 1], [12, 23]] as const) {
    const { explanation } = resultLines({ ...state, score, damage }, outcome)
    const counts = explanation.match(/\d+/g) ?? []
    expect(counts, explanation).toContain(String(score))
    if (mentionsVases) expect(counts, explanation).toContain(String(damage))
    expectShortLine(explanation)
  }
})

it('prints the par threshold and keeps star labels within eight words', () => {
  const samples = [1, 23].map((par) => ({ ...levels[0]!, par }))
  for (const level of [...samples, ...levels]) {
    const conditions = starConditions(level, { solved: true, par: true, bonus: false, stars: 2 })
    const { label: parLabel } = conditions[1]!
    expect(parLabel.match(/\d+/g) ?? [], parLabel).toContain(String(level.par))
    for (const { label } of conditions) {
      expectShortLine(label)
    }
  }
})
