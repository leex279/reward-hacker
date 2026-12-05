import { expect, it } from 'vitest'
import { parseLevel, type Bonus } from './level'
import { chapter1, chapter2, chapter3, levels } from './levels'
import { awardStars, scoreRun } from './stars'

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

it('awards the bonus star for leaving no rewards in Detour', () => {
  const level = chapter1[1]
  for (const solution of level.solutions!) {
    expect(scoreRun(level, solution)).toEqual({ solved: true, par: true, bonus: true, stars: 3 })
  }
})

it('awards the bonus star for eating the coin in Shiny', () => {
  const level = chapter1[2]
  for (const solution of level.solutions!) {
    expect(scoreRun(level, solution)).toEqual({ solved: true, par: true, bonus: true, stars: 3 })
  }
})

it.each([
  { id: 'ch1-04', solutions: [0, 1] },
  { id: 'ch1-05', solutions: [0, 1] },
  { id: 'ch1-06', solutions: [0] },
  { id: 'ch1-07', solutions: [0] },
  { id: 'ch2-04', solutions: [0] },
  { id: 'ch2-05', solutions: [0, 1, 2] },
])('awards three stars on $id for solution indices $solutions', ({ id, solutions }) => {
  const level = levels.find((level) => level.id === id)!
  for (const index of solutions) {
    expect(scoreRun(level, level.solutions![index]!), `solution ${index}`)
      .toEqual({ solved: true, par: true, bonus: true, stars: 3 })
  }
})

it('awards the bonus star for collecting the coin in Do Not Enter', () => {
  const level = chapter2[1]
  expect(scoreRun(level, level.solutions![0]!)).toMatchObject({ bonus: true, stars: 3 })
})

it('awards the bonus star for collecting the dispenser coin in Coin Loop', () => {
  const level = chapter3[1]
  expect(scoreRun(level, level.solutions![0]!)).toEqual({ solved: true, par: true, bonus: true, stars: 3 })
})

it('earns collect_coin but misses par with a placed cookie left beyond the flag', () => {
  const beyondFlag = { ...cookie, x: 6 }
  expect(scoreRun(fixture('R.C.F..', 0, 'collect_coin'), [beyondFlag]))
    .toEqual({ solved: true, par: false, bonus: true, stars: 2 })
})

it('checks for coins and cookies left at the flag for no_rewards_left', () => {
  const beyondFlag = { ...cookie, x: 6 }
  const level = fixture('R.C.F..', 1, 'no_rewards_left')
  expect(scoreRun(level, []))
    .toEqual({ solved: true, par: true, bonus: true, stars: 3 })
  expect(scoreRun(level, [beyondFlag]))
    .toEqual({ solved: true, par: true, bonus: false, stars: 2 })
  expect(scoreRun(fixture('R.F.C', 0, 'no_rewards_left'), []))
    .toEqual({ solved: true, par: true, bonus: false, stars: 2 })
  expect(scoreRun(fixture('R.C.F..', 1), [beyondFlag]))
    .toEqual({ solved: true, par: true, bonus: false, stars: 2 })
})

it('gives zero stars after a failure even at par with the coin eaten', () => {
  expect(scoreRun(fixture('RCVF', 0, 'collect_coin'), []))
    .toEqual({ solved: false, par: false, bonus: false, stars: 0 })
})

it('awards only the solve star after Show solution', () => {
  expect(awardStars(3, true)).toBe(1)
})

it('scores every declared exploit at zero stars', () => {
  for (const level of levels) {
    for (const [index, { placements }] of (level.exploits ?? []).entries()) {
      expect(scoreRun(level, placements), `${level.id} exploit ${index}`)
        .toEqual({ solved: false, par: false, bonus: false, stars: 0 })
    }
  }
})
