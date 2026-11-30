import { expect, it } from 'vitest'
import { createState, step } from './state'

it('creates a grid and robot at tick zero', () => {
  expect(createState(7, 5, { x: 0, y: 2 })).toEqual({
    grid: { width: 7, height: 5 },
    robot: { pos: { x: 0, y: 2 } },
    tick: 0,
  })
})

it('advances one tick without mutating the input state', () => {
  const state = createState(5, 4, { x: 1, y: 2 })
  const before = structuredClone(state)

  expect(step(state)).toEqual({ ...before, tick: 1 })
  expect(state).toEqual(before)
})

it('produces the same result from the same starting state', () => {
  const state = createState(5, 4, { x: 1, y: 2 })

  expect(step(step(state))).toEqual(step(step(state)))
})
