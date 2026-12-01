import type {} from '@vitest/browser-playwright'
import { expect, it, onTestFinished, vi } from 'vitest'
import { cdp } from 'vitest/browser'
import markup from '../../index.html?raw'
import { parseLevel } from '../sim/level'
import { createState, step } from '../sim/state'
import '../ui/style.css'
import { createBoard } from './board'

function mountPlayfield(): HTMLElement {
  const app = new DOMParser().parseFromString(markup, 'text/html').getElementById('app')!
  document.body.append(app)
  onTestFinished(() => app.remove())
  return app.querySelector<HTMLElement>('#playfield')!
}

function countResolvedTracks(trackList: string): number {
  // Strip bracketed line names, including escapes, from the resolved pixel sizes.
  const trackSizes = trackList.replace(/\[(?:\\.|[^\]\\])*\]/g, '')
  return trackSizes.split(/\s+/).filter((size) => size.endsWith('px')).length
}

it.each([
  [9, 7, 63],
  [7, 5, 35],
  [5, 3, 15],
])('lays out a %i × %i board with %i cells', (width, height, count) => {
  const viewportWidth = window.innerWidth
  expect(viewportWidth).toBe(375)

  const playfield = mountPlayfield()

  const floor = '.'.repeat(width - 1)
  const rows = [`R${floor}`, ...Array<string>(height - 2).fill('.'.repeat(width)), `${floor}F`]
  const level = parseLevel({ id: 'grid', name: 'Grid', caption: 'Grid size.', rows, tray: {}, par: 0 })
  const state = createState(level, [])
  createBoard(playfield, state.grid, () => {}).paint(state)

  const board = playfield.querySelector<HTMLElement>('.board')!
  const cells = board.querySelectorAll('.cell')
  expect(cells).toHaveLength(count)

  const { gridTemplateColumns, gridTemplateRows } = getComputedStyle(board)
  expect(countResolvedTracks(gridTemplateColumns)).toBe(width)
  expect(countResolvedTracks(gridTemplateRows)).toBe(height)

  const cellBounds = Array.from(cells, (cell) => cell.getBoundingClientRect())
  const columnStarts = new Set(cellBounds.map(({ left }) => left))
  const rowStarts = new Set(cellBounds.map(({ top }) => top))
  const occupiedSlots = new Set(cellBounds.map(({ left, top }) => `${left},${top}`))
  expect(columnStarts.size).toBe(width)
  expect(rowStarts.size).toBe(height)
  expect(occupiedSlots.size).toBe(count)

  expect(Math.min(...columnStarts)).toBeGreaterThanOrEqual(0)
  expect(Math.max(...cellBounds.map(({ right }) => right))).toBeLessThanOrEqual(viewportWidth)

  for (const bounds of cellBounds) {
    expect(bounds.width).toBeGreaterThanOrEqual(40)
    expect(bounds.height).toBeGreaterThanOrEqual(40)
  }
})

const effectsLevel = parseLevel({
  id: 'effects', name: 'Effects', caption: 'Watch the robot.',
  rows: ['R.VVC#F', '.......'], tray: {}, par: 0,
})
const start = createState(effectsLevel, [])
const approach = step(start)
const firstBreak = step(approach)
const secondBreak = step(firstBreak)
const reachCoin = step(secondBreak)
const eatAndBump = step(reachCoin)
const effectTick = 1000

async function setReducedMotion(value: 'no-preference' | 'reduce'): Promise<void> {
  const session = cdp()
  onTestFinished(async () => { await session.send('Emulation.setEmulatedMedia', { features: [] }) })
  await session.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value }] })
}

it('plays only the effects from a tick and shatters each vase on arrival', async () => {
  await setReducedMotion('no-preference')
  const playfield = mountPlayfield()
  playfield.style.setProperty('--tick', `${effectTick}ms`)
  const burst = vi.fn()
  const view = createBoard(playfield, start.grid, () => {}, () => ({ burst, clear: vi.fn() }))
  const robot = playfield.querySelector<HTMLElement>('.robot')!
  const icon = robot.querySelector('.robot-icon')!
  const vases = [2, 3].map((x) => playfield.querySelector(`.cell[data-x="${x}"][data-y="0"]`)!)
  const expectEffects = (...names: string[]) => {
    expect(['walk', 'bounce', 'shake'].filter((name) => icon.classList.contains(name))).toEqual(names)
    expect(icon.getAnimations().map((effect) => (effect as CSSAnimation).animationName)).toEqual(names)
  }

  view.paint(start)
  expectEffects()
  view.paint(approach)
  expectEffects('walk')
  const [approachWalk] = icon.getAnimations()
  expect(approachWalk).toBeDefined()
  expect(burst).not.toHaveBeenCalled()

  view.paint(firstBreak)
  expectEffects('walk')
  expect(icon.getAnimations()[0]).not.toBe(approachWalk)
  expect(vases[0]!.textContent).toBe('🏺')
  expect(burst).not.toHaveBeenCalled()
  const firstArrival = robot.getAnimations()[0]!.finished
  view.paint(secondBreak)
  await firstArrival.catch(() => {})
  expect(vases[0]!.textContent).toBe('💥')
  expect(burst).toHaveBeenNthCalledWith(1, 2.5 / start.grid.width, 0.5 / start.grid.height)

  expect(vases[1]!.textContent).toBe('🏺')
  expect(burst).toHaveBeenCalledTimes(1)
  const [secondMove] = robot.getAnimations()
  const secondArrival = secondMove!.finished
  secondMove!.finish()
  await secondArrival
  expect(vases[1]!.textContent).toBe('💥')
  expect(burst).toHaveBeenNthCalledWith(2, 3.5 / start.grid.width, 0.5 / start.grid.height)

  view.paint(reachCoin)
  expectEffects('walk')
  for (const [type, cue] of [['ate', 'bounce'], ['bumped', 'shake']] as const) {
    view.paint({ ...eatAndBump, events: eatAndBump.events.filter((event) => event.type === type) })
    expectEffects(cue)
  }
  view.paint({ ...eatAndBump, events: [] })
  expectEffects()
  expect(burst).toHaveBeenCalledTimes(2)
})

it('shows snapped moves, broken vases, and color cues with reduced motion', async () => {
  await setReducedMotion('reduce')
  expect(window.matchMedia('(prefers-reduced-motion: reduce)').matches).toBe(true)
  const playfield = mountPlayfield()
  playfield.style.setProperty('--tick', `${effectTick}ms`)
  const view = createBoard(playfield, start.grid, () => {})
  const robot = playfield.querySelector<HTMLElement>('.robot')!
  const icon = robot.querySelector('.robot-icon')!
  const vase = playfield.querySelector('.cell[data-x="2"][data-y="0"]')!
  const requestFrame = vi.spyOn(window, 'requestAnimationFrame')
  onTestFinished(() => { requestFrame.mockRestore() })

  view.paint(start)
  const { backgroundColor, outlineColor } = getComputedStyle(icon)
  view.paint(firstBreak)
  expect(robot.getAnimations()).toHaveLength(0)
  expect(icon.getAnimations()).toHaveLength(0)
  expect(robot.getBoundingClientRect().x).toBeCloseTo(vase.getBoundingClientRect().x, 1)
  expect(vase.textContent).toBe('💥')
  expect(vase.classList.contains('broken')).toBe(true)
  expect(requestFrame).not.toHaveBeenCalled()

  view.paint(eatAndBump)
  for (const animation of icon.getAnimations()) animation.currentTime = effectTick / 2
  const cue = getComputedStyle(icon)
  expect(icon.classList.contains('bounce')).toBe(true)
  expect(icon.classList.contains('shake')).toBe(true)
  expect(cue.backgroundColor).not.toBe(backgroundColor)
  expect(cue.outlineColor).not.toBe(outlineColor)
  expect([cue.transform, cue.translate, cue.scale]).toEqual(['none', 'none', 'none'])
})
