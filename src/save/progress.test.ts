import { expect, it } from 'vitest'
import { parseLevel } from '../sim/level'
import type { Chapter } from '../sim/levels'
import { failedRuns, isCleared, isUnlocked, lockingChapter } from './progress'
import { emptySave, type SaveData } from './save'

function level(id: string) {
  return parseLevel({ id, name: id, caption: 'Reach the flag.', rows: ['RF'], tray: {}, par: 0 })
}

const campaign = [
  { id: 'ch1', levels: [level('intro'), level('detour'), level('finish')] },
  { id: 'ch2', levels: [level('bridge')] },
  { id: 'ch3', levels: [] },
] as const satisfies readonly Chapter[]
const oneStarEach: SaveData['stars'] = { intro: 1, detour: 1, finish: 1 }

it('counts failures since the last solve of the requested level', () => {
  const fresh = emptySave('intro')
  const save = { ...fresh, fails: { detour: { total: 7, atLastSolve: 4 } } }
  expect(failedRuns(fresh, 'detour')).toBe(0)
  expect(failedRuns(save, 'intro')).toBe(0)
  expect(failedRuns(save, 'detour')).toBe(3)
})

it.each([
  ['a fresh save', {}],
  ['two three-star wins', { intro: 3, finish: 3 }],
] as const)('locks Chapter 2 with %s', (_description, stars) => {
  expect(isUnlocked(campaign, 0, stars)).toBe(true)
  expect(isUnlocked(campaign, 1, stars)).toBe(false)
})

it.each([
  ['one star per level', oneStarEach],
  ['mixed scores', { intro: 3, detour: 1, finish: 2 }],
] as const)('unlocks Chapter 2 with %s', (_description, stars) => {
  expect(isUnlocked(campaign, 1, stars)).toBe(true)
})

it('unlocks Chapter 3 when Chapter 2 clears', () => {
  expect(isUnlocked(campaign, 2, oneStarEach)).toBe(false)
  expect(isUnlocked(campaign, 2, { intro: 1, bridge: 1 })).toBe(true)
})

it('identifies the previous chapter while it blocks access', () => {
  expect(lockingChapter(campaign, 1, {})).toBe(0)
  expect(lockingChapter(campaign, 2, oneStarEach)).toBe(1)
})

it('leaves the empty chapter uncleared', () => {
  expect(isCleared(campaign[2], oneStarEach)).toBe(false)
})
