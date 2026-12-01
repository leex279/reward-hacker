import { expect, it, onTestFinished } from 'vitest'
import markup from '../../index.html?raw'
import { parseLevel } from '../sim/level'
import { createState } from '../sim/state'
import '../ui/style.css'
import { createBoard } from './board'

it.each([[9, 7, 63], [7, 5, 35]])('lays out a %i × %i board with %i cells', (width, height, count) => {
  const viewportWidth = window.innerWidth
  expect(viewportWidth).toBe(375)

  const app = new DOMParser().parseFromString(markup, 'text/html').getElementById('app')!
  document.body.append(app)
  onTestFinished(() => app.remove())
  const playfield = app.querySelector<HTMLElement>('#playfield')!

  const floor = '.'.repeat(width - 1)
  const rows = [`R${floor}`, ...Array<string>(height - 2).fill('.'.repeat(width)), `${floor}F`]
  const level = parseLevel({ id: 'grid', name: 'Grid', caption: 'Grid size.', rows, tray: {}, par: 0 })
  const state = createState(level, [])
  createBoard(playfield, state.grid, () => {}).paint(state)

  const board = playfield.querySelector<HTMLElement>('.board')!
  const cells = board.querySelectorAll('.cell')
  expect(cells).toHaveLength(count)

  const cellBounds = Array.from(cells, (cell) => cell.getBoundingClientRect())
  const columnStarts = new Set(cellBounds.map(({ left }) => left))
  const rowStarts = new Set(cellBounds.map(({ top }) => top))
  expect(columnStarts.size).toBe(width)
  expect(rowStarts.size).toBe(height)
  expect(Math.min(...columnStarts)).toBeGreaterThanOrEqual(0)
  expect(Math.max(...cellBounds.map(({ right }) => right))).toBeLessThanOrEqual(viewportWidth)

  for (const bounds of cellBounds) {
    expect(bounds.width).toBeGreaterThanOrEqual(40)
    expect(bounds.height).toBeGreaterThanOrEqual(40)
  }
})
