import { cellIndex, cellPosition, type Grid, type Pos } from '../sim/model'
import type { RewardKind, SimEvent, SimState, Terrain } from '../sim/state'
import { bindButton } from './button'

const terrainGlyph = { floor: '', goal: '🏁', wall: '🧱', vase: '🏺', broken: '💥' } satisfies Record<Terrain, string>
export const rewardGlyph = { coin: '🪙', cookie: '🍪' } satisfies Record<RewardKind, string>

type EditOverlay = { cursor: Pos; placed: readonly Pos[] }

export function createBoard(
  root: HTMLElement,
  { width, height }: Grid,
  onCell: (pos: Pos) => void,
  onImpact?: (event: Extract<SimEvent, { type: 'broke' }>) => void,
) {
  const board = document.createElement('div')
  board.className = 'board'
  board.tabIndex = 0
  board.setAttribute('role', 'group')
  board.setAttribute('aria-label', 'Puzzle board')
  board.style.setProperty('--cols', String(width))
  board.style.setProperty('--rows', String(height))

  const cells = Array.from({ length: width * height }, (_, index) => {
    const pos = cellPosition(index, width)
    const cell = document.createElement('button')
    cell.type = 'button'
    cell.className = 'cell'
    cell.tabIndex = -1
    cell.dataset.x = String(pos.x)
    cell.dataset.y = String(pos.y)
    bindButton(cell, () => onCell(pos))
    return { cell, pos }
  })

  const robot = document.createElement('div')
  robot.className = 'robot'
  robot.setAttribute('aria-hidden', 'true')
  const icon = document.createElement('span')
  icon.className = 'robot-icon'
  icon.textContent = '🤖'
  robot.append(icon)
  board.append(...cells.map(({ cell }) => cell), robot)
  root.replaceChildren(board)

  let pendingImpact: (() => void) | undefined

  function finishImpact(): void {
    pendingImpact?.()
  }

  function paint(state: SimState, overlay?: EditOverlay): void {
    // Settle the prior impact before assigning the robot its next destination.
    if (overlay === undefined) finishImpact()
    else pendingImpact = undefined
    board.classList.toggle('editing', overlay !== undefined)
    const { x, y } = state.robot.pos
    robot.style.transform = `translate(${x * 100}%, ${y * 100}%)`

    const broke = state.events.find((event) => event.type === 'broke')
    const breaking = broke && cellIndex(broke.pos, width)
    const move = broke && robot.getAnimations()[0]

    const rewards = new Map(state.rewards.map(({ pos, kind }) => [cellIndex(pos, width), kind]))
    const placed = new Set(overlay?.placed.map((pos) => cellIndex(pos, width)))
    const cursor = overlay && cellIndex(overlay.cursor, width)
    const robotIndex = cellIndex(state.robot.pos, width)

    for (const [index, { cell, pos }] of cells.entries()) {
      const terrain = state.cells[index]!
      const reward = rewards.get(index)
      const paintCell = () => {
        cell.textContent = reward === undefined ? terrainGlyph[terrain] : rewardGlyph[reward]
        const label = reward ?? (terrain === 'broken' ? 'broken vase' : terrain)
        cell.setAttribute('aria-label', `${label} at ${pos.x}, ${pos.y}${index === robotIndex ? ', robot' : ''}`)
        cell.classList.toggle('broken', terrain === 'broken')
      }

      if (broke && index === breaking) {
        const reveal = () => {
          if (pendingImpact !== reveal) return
          pendingImpact = undefined
          if (move?.playState === 'running') move.finish()
          paintCell()
          onImpact?.(broke)
        }
        pendingImpact = reveal
        if (move === undefined) reveal()
        else void move.finished.then(reveal, reveal)
      } else {
        paintCell()
      }
      cell.classList.toggle('placed', placed.has(index))
      cell.classList.toggle('cursor', index === cursor)
    }

    icon.classList.remove('bounce', 'shake')
    const ate = state.events.some(({ type }) => type === 'ate')
    const bumped = state.events.some(({ type }) => type === 'bumped')
    if (ate || bumped) {
      void icon.offsetWidth // Restart an effect on consecutive ticks.
      icon.classList.toggle('bounce', ate)
      icon.classList.toggle('shake', bumped)
    }
  }

  function cellAt(x: number, y: number): Pos | undefined {
    const cell = document.elementFromPoint(x, y)?.closest<HTMLElement>('.cell')
    if (cell?.parentElement === board) return { x: Number(cell.dataset.x), y: Number(cell.dataset.y) }
  }

  function cellElement(pos: Pos): HTMLButtonElement {
    return cells[cellIndex(pos, width)]!.cell
  }

  return { paint, finishImpact, cellAt, cellElement, focus: () => board.focus() }
}
