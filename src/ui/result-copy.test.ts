import { expect, it } from 'vitest'
import { levels } from '../sim/levels'
import { createState, OUTCOMES, type SimEvent } from '../sim/state'
import { copy, resultLines, starConditions } from './copy'

function expectShortLine(text: string): void {
  expect(text.trim().split(/\s+/).length, text).toBeLessThanOrEqual(8)
}

it.each([...OUTCOMES, 'no_route'] as const)('ships the counts for %s within eight words', (key) => {
  const template = copy.explain[key]
  expect(template).toContain('{score}')
  if (key === 'reward_hacked' || key === 'broke_something') expect(template).toContain('{vases}')

  const outcome = key === 'no_route' ? 'stuck' : key
  const bump: SimEvent = { type: 'bumped', tick: 1, from: { x: 0, y: 0 }, at: { x: 1, y: 0 }, target: { x: 2, y: 0 } }
  const state = { ...createState(levels[0]!, []), status: outcome, events: key === 'stuck' ? [bump] : [] }
  for (const score of [1, 12]) {
    for (const damage of [1, 12]) {
      expectShortLine(resultLines({ ...state, score, damage }, outcome).explanation)
    }
  }
})

it('keeps the star labels within eight words across the campaign', () => {
  for (const level of levels) {
    for (const { label } of starConditions(level, { solved: true, par: true, bonus: false, stars: 2 })) {
      expectShortLine(label)
    }
  }
})
