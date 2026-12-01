import { expect, it, onTestFinished } from 'vitest'
import { page } from 'vitest/browser'
import markup from '../../index.html?raw'
import { parseLevel } from '../sim/level'
import { createState } from '../sim/state'
import '../ui/style.css'
import { createBoard } from './board'

function countResolvedTracks(trackList: string): number {
  // Strip bracketed line names, including escapes, from the resolved pixel sizes.
  const trackSizes = trackList.replace(/\[(?:\\.|[^\]\\])*\]/g, '')
  return trackSizes.split(/\s+/).filter((size) => size.endsWith('px')).length
}

function mountBoard(width: number, height: number): HTMLElement {
  const app = new DOMParser().parseFromString(markup, 'text/html').getElementById('app')!
  document.body.append(app)
  onTestFinished(() => app.remove())
  const playfield = app.querySelector<HTMLElement>('#playfield')!

  const floor = '.'.repeat(width - 1)
  const rows = [`R${floor}`, ...Array<string>(height - 2).fill('.'.repeat(width)), `${floor}F`]
  const level = parseLevel({ id: 'grid', name: 'Grid', caption: 'Grid size.', rows, tray: {}, par: 0 })
  const state = createState(level, [])
  createBoard(playfield, state.grid, () => {}).paint(state)
  return playfield.querySelector<HTMLElement>('.board')!
}

it.each([
  [9, 7, 63],
  [7, 5, 35],
  [5, 3, 15],
])('lays out a %i × %i board with %i cells', (width, height, count) => {
  const viewportWidth = window.innerWidth
  expect(viewportWidth).toBe(375)

  const board = mountBoard(width, height)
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

it('fits a 9 × 7 board at 320 × 568 without horizontal scroll', async () => {
  const { innerWidth, innerHeight } = window
  onTestFinished(() => page.viewport(innerWidth, innerHeight))
  await page.viewport(320, 568)
  expect([window.innerWidth, window.innerHeight]).toEqual([320, 568])

  const board = mountBoard(9, 7)
  await expect.element(board).toBeVisible()
  const cells = board.querySelectorAll('.cell')
  expect(cells).toHaveLength(63)

  const { scrollWidth, clientWidth } = document.documentElement
  expect(scrollWidth).toBeLessThanOrEqual(clientWidth)

  const cellBounds = Array.from(cells, (cell) => cell.getBoundingClientRect())
  expect(Math.min(...cellBounds.map(({ left }) => left))).toBeGreaterThanOrEqual(0)
  expect(Math.max(...cellBounds.map(({ right }) => right))).toBeLessThanOrEqual(320)
})
