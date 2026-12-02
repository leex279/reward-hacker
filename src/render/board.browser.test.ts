import { expect, it, onTestFinished } from 'vitest'
import { commands } from 'vitest/browser'
import markup from '../../index.html?raw'
import { parseLevel } from '../sim/level'
import { createState } from '../sim/state'
import '../ui/style.css'
import { createBoard } from './board'
import { boardFixture, readBoardLayout } from './board.browser-fixture'

function countResolvedTracks(trackList: string): number {
  // Strip bracketed line names, including escapes, from the resolved pixel sizes.
  const trackSizes = trackList.replace(/\[(?:\\.|[^\]\\])*\]/g, '')
  return trackSizes.split(/\s+/).filter((size) => size.endsWith('px')).length
}

function mountBoard(width: number, height: number): HTMLElement {
  const app = new DOMParser().parseFromString(markup, 'text/html').getElementById('app')!
  // This fixture mounts the board directly, bypassing the app boot that shows the game.
  app.querySelector<HTMLElement>('#game')!.hidden = false
  document.body.append(app)
  onTestFinished(() => app.remove())
  const playfield = app.querySelector<HTMLElement>('#playfield')!

  const level = parseLevel(boardFixture(width, height))
  const state = createState(level, [])
  createBoard(playfield, state.grid, () => {}).paint(state)
  return playfield.querySelector<HTMLElement>('.board')!
}

function expectBoardLayout(
  { gridTemplateColumns, gridTemplateRows, cellBounds }: ReturnType<typeof readBoardLayout>,
  width: number,
  height: number,
  viewportWidth: number,
) {
  expect(countResolvedTracks(gridTemplateColumns)).toBe(width)
  expect(countResolvedTracks(gridTemplateRows)).toBe(height)

  const columnStarts = new Set(cellBounds.map(({ left }) => left))
  const rowStarts = new Set(cellBounds.map(({ top }) => top))
  const occupiedSlots = new Set(cellBounds.map(({ left, top }) => `${left},${top}`))
  expect(columnStarts.size).toBe(width)
  expect(rowStarts.size).toBe(height)
  expect(occupiedSlots.size).toBe(width * height)

  expect(Math.min(...columnStarts)).toBeGreaterThanOrEqual(0)
  expect(Math.max(...cellBounds.map(({ right }) => right))).toBeLessThanOrEqual(viewportWidth)
}

it.each([
  [9, 7, 63],
  [7, 5, 35],
  [5, 3, 15],
])('lays out a %i × %i board with %i cells', (width, height, count) => {
  expect(window.innerWidth).toBe(375)

  const layout = readBoardLayout(mountBoard(width, height))
  expectBoardLayout(layout, width, height, window.innerWidth)
  expect(layout.cellBounds).toHaveLength(count)
  for (const bounds of layout.cellBounds) {
    expect(bounds.width).toBeGreaterThanOrEqual(40)
    expect(bounds.height).toBeGreaterThanOrEqual(40)
  }
})

it('fits a 9 × 7 board at 320 × 568 without horizontal scroll', async () => {
  const viewport = { width: 320, height: 568 }
  const layout = await commands.measureMobileBoard(boardFixture(9, 7), viewport)
  expect(layout.clientWidth).toBe(viewport.width)
  expect(layout.visualWidth).toBe(viewport.width)
  expect(layout.scrollWidth).toBeLessThanOrEqual(viewport.width)
  expectBoardLayout(layout, 9, 7, viewport.width)
})
