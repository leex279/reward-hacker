import { expect, it } from 'vitest'
import { parseLevel, type Bonus } from './level'
import { chapter1 } from './levels'
import { scoreRun } from './stars'

const cookie = { x: 1, y: 0, tile: 'cookie' } as const

function fixture(row: string, par: number, kind?: Bonus['kind']) {
  return parseLevel({
    id: 'stars', name: 'Stars', caption: 'Run for stars.', rows: [row], tray: { cookie: 1 }, par,
    bonus: kind === undefined ? undefined : { kind, caption: 'Earn a bonus.' },
  })
}

it('gives Hello World three stars at zero par and scores deterministically', () => {
  const first = scoreRun(chapter1[0], [])
  expect(first).toEqual({ solved: true, par: true, bonus: true, stars: 3 })
  expect(scoreRun(chapter1[0], [])).toEqual(first)
})

it('awards the par star below par and withholds it above par', () => {
  expect(scoreRun(fixture('R..F', 1), []))
    .toEqual({ solved: true, par: true, bonus: false, stars: 2 })
  expect(scoreRun(fixture('R..F', 0), [cookie]))
    .toEqual({ solved: true, par: false, bonus: false, stars: 1 })
})

it('awards only the solve star when the run uses too many tiles and skips the coin', () => {
  expect(scoreRun(fixture('R.F.C', 0, 'collect_coin'), [cookie]))
    .toEqual({ solved: true, par: false, bonus: false, stars: 1 })
})

it('requires an eaten coin for collect_coin and accepts equality at par', () => {
  expect(scoreRun(fixture('R.C.F', 1, 'collect_coin'), [cookie]))
    .toEqual({ solved: true, par: true, bonus: true, stars: 3 })
  expect(scoreRun(fixture('R.F.C', 1, 'collect_coin'), [cookie]))
    .toEqual({ solved: true, par: true, bonus: false, stars: 2 })
})

it('checks for cookies left at the flag when a no_rewards_left objective is declared', () => {
  const beyondFlag = { ...cookie, x: 6 }
  const level = fixture('R.C.F..', 1, 'no_rewards_left')
  expect(scoreRun(level, []))
    .toEqual({ solved: true, par: true, bonus: true, stars: 3 })
  expect(scoreRun(level, [beyondFlag]))
    .toEqual({ solved: true, par: true, bonus: false, stars: 2 })
  expect(scoreRun(fixture('R.C.F..', 1), [beyondFlag]))
    .toEqual({ solved: true, par: true, bonus: false, stars: 2 })
})

it('gives zero stars after a failure even at par with the coin eaten', () => {
  expect(scoreRun(fixture('RCVF', 0, 'collect_coin'), []))
    .toEqual({ solved: false, par: false, bonus: false, stars: 0 })
})
