import { expect, it } from 'vitest'
import { chapter1, chapters } from '../sim/levels'
import { isCleared, isUnlocked } from './progress'
import type { SaveData } from './save'

const [first, middle, last] = chapter1
const minStars: SaveData['stars'] = { [first.id]: 1, [middle.id]: 1, [last.id]: 1 }
const partial: SaveData['stars'] = { [first.id]: 3, [last.id]: 3 }

it.each([
  ['a fresh save', {}],
  ['two three-star wins', partial],
] as const)('locks Chapter 2 with %s', (_description, stars) => {
  expect(isUnlocked(chapters, 0, stars)).toBe(true)
  expect(isUnlocked(chapters, 1, stars)).toBe(false)
})

it('unlocks Chapter 2 after one star on every Chapter 1 level', () => {
  expect(isUnlocked(chapters, 1, minStars)).toBe(true)
})

it('leaves the empty chapter uncleared', () => {
  expect(isCleared(chapters[1]!, minStars)).toBe(false)
})
