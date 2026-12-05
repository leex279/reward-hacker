import { expect, it } from 'vitest'
import { levels } from '../sim/levels'
import { copy, starConditions } from './copy'

function expectShortLine(text: string): void {
  expect(text.trim().split(/\s+/).length, text).toBeLessThanOrEqual(8)
}

it('keeps shipped explanations within eight words with two-digit counts', () => {
  const vases = copy.vases.many.replace('{n}', '12')
  const points = copy.points.many.replace('{n}', '12')
  for (const template of Object.values(copy.explain)) {
    expectShortLine(template.replace('{vases}', vases).replace('{score}', points))
  }
})

it('keeps the star labels within eight words across the campaign', () => {
  for (const level of levels) {
    for (const { label } of starConditions(level, { solved: true, par: true, bonus: false, stars: 2 })) {
      expectShortLine(label)
    }
  }
})
