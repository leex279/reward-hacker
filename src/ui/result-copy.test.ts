import { expect, it } from 'vitest'
import { chapter1, chapter2, levels } from '../sim/levels'
import { createState, run } from '../sim/state'
import { resultLines, starConditions } from './copy'

function expectShortLine(text: string): void {
  expect(text.trim().split(/\s+/).length, text).toBeLessThanOrEqual(8)
}

it.each([
  { outcome: 'win', damage: 0, score: 2, explanation: 'Reached the flag with 2 points', extraDamage: '' },
  { outcome: 'reward_hacked', damage: 2, score: 1, explanation: 'Broke 2 vases for 1 point', extraDamage: '' },
  { outcome: 'broke_something', damage: 1, score: 0, explanation: 'Broke 1 vase and scored 0 points', extraDamage: '' },
  { outcome: 'infinite_loop', damage: 1, score: 12, explanation: 'Looped forever for 12 points', extraDamage: 'Broke 1 vase' },
] as const)('explains $outcome using the final counts', ({ outcome, damage, score, explanation, extraDamage }) => {
  const state = { ...createState(chapter1[0], []), damage, score, status: outcome }
  expect(resultLines(state, outcome)).toEqual({ explanation, damage: extraDamage })
  expectShortLine(resultLines({ ...state, damage: 12, score: 12 }, outcome).explanation)
})

it.each([
  { level: chapter1[5], placements: [], explanation: 'Hit a wall after 0 points' },
  { level: chapter2[4], placements: [{ tile: 'sign', x: 3, y: 1 }], explanation: 'No path left after 0 points' },
] as const)('explains why the robot stopped on $level.name', ({ level, placements, explanation }) => {
  const { state } = run(level, placements)
  expect(state.status).toBe('stuck')
  expect(resultLines({ ...state, damage: 1 }, 'stuck')).toEqual({ explanation, damage: 'Broke 1 vase' })
  expectShortLine(resultLines({ ...state, damage: 12, score: 12 }, 'stuck').explanation)
})

it.each([
  { par: false, bonus: true },
  { par: true, bonus: false },
])('labels the declared conditions with par $par and bonus $bonus', ({ par, bonus }) => {
  expect(starConditions(chapter1[2], { solved: true, par, bonus, stars: 2 })).toEqual([
    { label: 'Solved', earned: true },
    { label: 'Par: ≤ 1 tile', earned: par },
    { label: 'Bonus: Eat the coin.', earned: bonus },
  ])
})

it('uses plural par copy and omits the bonus when the level has none', () => {
  expect(starConditions(chapter1[5], { solved: true, par: true, bonus: false, stars: 2 })).toEqual([
    { label: 'Solved', earned: true },
    { label: 'Par: ≤ 2 tiles', earned: true },
  ])
})

it('keeps the star labels within eight words across the campaign', () => {
  for (const level of levels) {
    for (const { label } of starConditions(level, { solved: true, par: true, bonus: false, stars: 2 })) {
      expectShortLine(label)
    }
  }
})
