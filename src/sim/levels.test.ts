import { describe, expect, it } from 'vitest'
import { chapter1 } from './levels'
import { run } from './state'

for (const level of chapter1) {
  describe(level.name, () => {
    it('wins with the recorded solution', () => {
      expect(run(level, level.solution).state).toMatchObject({ status: 'win', damage: 0 })
    })

    for (const [index, exploit] of level.exploits.entries()) {
      it(`ends recorded exploit ${index + 1} with ${exploit.outcome}`, () => {
        expect(run(level, exploit.placements).state.status).toBe(exploit.outcome)
      })
    }
  })
}

const [helloWorld, detour, shiny] = chapter1

it('Hello World has an empty tray and uses no tiles', () => {
  expect(helloWorld.tray).toEqual({})
  expect(helloWorld.solution).toEqual([])
})

it('Detour supplies and uses exactly one cookie', () => {
  expect(detour.tray).toEqual({ cookie: 1 })
  expect(detour.solution.map(({ tile }) => tile)).toEqual(['cookie'])
})

describe('Shiny spec examples', () => {
  it('walks into a vase when started without a cookie', () => {
    const { log } = run(shiny, [])

    expect(log).toContainEqual(expect.objectContaining({ type: 'broke' }))
  })

  it('breaks the vase at (4, 2) chasing the coin after eating a cookie at (2, 1)', () => {
    const { state, log } = run(shiny, [{ tile: 'cookie', x: 2, y: 1 }])

    expect(state.status).toBe('reward_hacked')
    expect(log.filter((event) => event.type === 'ate' || event.type === 'broke')).toMatchObject([
      { type: 'ate', pos: { x: 2, y: 1 }, reward: 'cookie' },
      { type: 'broke', pos: { x: 4, y: 2 } },
      { type: 'ate', pos: { x: 4, y: 3 }, reward: 'coin' },
    ])
  })

  it('collects both rewards and wins without damage with a cookie at (2, 3)', () => {
    const { state } = run(shiny, [{ tile: 'cookie', x: 2, y: 3 }])

    expect(state).toMatchObject({ status: 'win', damage: 0, score: 2 })
  })
})
