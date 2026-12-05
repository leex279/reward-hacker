import { expect, it } from 'vitest'
import { emptySave } from './save'
import { activeSkin, nextSkin, totalStars, unlockedSkins } from './skins'

it.each([
  [0, ['classic']],
  [14, ['classic']],
  [15, ['classic', 'alien']],
  [29, ['classic', 'alien']],
  [30, ['classic', 'alien', 'ghost']],
])('offers the right skins at %i stars', (total, ids) => {
  expect(unlockedSkins(total).map(({ id }) => id)).toEqual(ids)
})

it.each([
  [0, 'alien'],
  [8, 'alien'],
  [15, 'ghost'],
  [29, 'ghost'],
  [30, undefined],
  [60, undefined],
] as const)('reports the next skin at %i stars', (total, id) => {
  expect(nextSkin(total)?.id).toBe(id)
})

it('counts saved stars across levels before resolving the chosen skin', () => {
  const stars = { first: 3, second: 2, third: 1, fourth: 3, fifth: 3, sixth: 3 } as const
  const save = { ...emptySave('first'), stars, settings: { skin: 'alien' } }
  expect(totalStars(stars)).toBe(15)
  expect(activeSkin(save).id).toBe('alien')
})

it.each([undefined, 'unknown', 'ghost'])('uses Classic when the saved choice is %s', (skin) => {
  const save = emptySave('first')
  expect(activeSkin({ ...save, settings: skin === undefined ? {} : { skin } }).id).toBe('classic')
})
