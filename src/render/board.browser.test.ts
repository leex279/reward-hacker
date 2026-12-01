import { expect, it, onTestFinished } from 'vitest'
import markup from '../../index.html?raw'
import { parseLevel } from '../sim/level'
import { createState } from '../sim/state'
import '../ui/style.css'
import { createBoard } from './board'

it.each([[9, 7, 63], [7, 5, 35]])('lays out a %i × %i board with %i cells', (width, height, count) => {
  expect(window.innerWidth).toBe(375)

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

  const { gridTemplateColumns, gridTemplateRows } = getComputedStyle(board)
  expect(gridTemplateColumns.split(' ')).toHaveLength(width)
  expect(gridTemplateRows.split(' ')).toHaveLength(height)
  for (const cell of cells) {
    const bounds = cell.getBoundingClientRect()
    expect(bounds.width).toBeGreaterThanOrEqual(40)
    expect(bounds.height).toBeGreaterThanOrEqual(40)
  }
})
