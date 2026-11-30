import { expect, it } from 'vitest'
import { createState, step } from './state'

it('creates a grid and robot at tick zero', () => {
  expect(createState(7, 5, { x: 0, y: 2 })).toEqual({
    grid: { width: 7, height: 5 },
    robot: { pos: { x: 0, y: 2 } },
    tick: 0,
  })

  expect(createState(9, 7, { x: 0, y: 2 }).grid).toEqual({ width: 9, height: 7 })
})

it('advances one tick without mutating the input state', () => {
  const state = createState(5, 4, { x: 1, y: 2 })
  const before = structuredClone(state)

  expect(step(state)).toEqual({ ...before, tick: 1 })
  expect(state).toEqual(before)
})

it('produces the same result from the same starting state', () => {
  function advanceTwice() {
    const first = step(createState(5, 4, { x: 1, y: 2 }))
    return [first, step(first)]
  }

  const firstRun = advanceTwice()
  const secondRun = advanceTwice()

  expect(firstRun.map(({ tick }) => tick)).toEqual([1, 2])
  expect(secondRun.map(({ tick }) => tick)).toEqual([1, 2])
  expect(firstRun).toEqual(secondRun)
})
