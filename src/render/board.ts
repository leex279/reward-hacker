import type { SimState } from '../sim/state'

export function renderBoard(root: HTMLElement, state: SimState): void {
  const { grid, robot } = state
  const board = document.createElement('div')
  board.className = 'board'
  board.style.setProperty('--cols', String(grid.width))
  board.style.setProperty('--rows', String(grid.height))

  for (let y = 0; y < grid.height; y++) {
    for (let x = 0; x < grid.width; x++) {
      const cell = document.createElement('div')
      cell.className = 'cell'
      cell.dataset.x = String(x)
      cell.dataset.y = String(y)

      if (x === robot.pos.x && y === robot.pos.y) {
        cell.classList.add('cell--robot')
        cell.textContent = '🤖'
      }

      board.append(cell)
    }
  }

  root.replaceChildren(board)
}
