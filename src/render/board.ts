import type { SimState } from '../sim/state'

export function renderBoard(root: HTMLElement, state: SimState): void {
  const { width, height } = state.grid
  const board = document.createElement('div')
  board.className = 'board'
  board.style.setProperty('--cols', String(width))
  board.style.setProperty('--rows', String(height))

  for (let index = 0; index < width * height; index++) {
    const cell = document.createElement('div')
    cell.className = 'cell'
    board.append(cell)
  }

  root.replaceChildren(board)
}
