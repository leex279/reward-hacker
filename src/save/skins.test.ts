import { expect, it } from 'vitest'
import { emptySave } from './save'
import { activeSkin, totalStars, unlockedSkins } from './skins'

it.each([
  [0, ['classic']],
  [14, ['classic']],
  [15, ['classic', 'alien']],
  [29, ['classic', 'alien']],
  [30, ['classic', 'alien', 'ghost']],
])('offers the right skins at %i stars', (total, ids) => {
  expect(unlockedSkins(total).map(({ id }) => id)).toEqual(ids)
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

it('keeps skin imports out of the simulation', () => {
  const sources = import.meta.glob<string>(['../sim/**/*.ts', '!../sim/**/*.test.ts'], {
    eager: true, import: 'default', query: '?raw',
  })
  for (const [path, source] of Object.entries(sources)) {
    expect(source, path).not.toMatch(/\b(?:from\s+|import\s*(?:\(\s*)?)['"][^'"]*\/skins(?:\.ts)?['"]/)
  }
})
