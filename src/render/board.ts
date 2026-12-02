import { cellIndex, cellPosition, type Grid, type Pos } from '../sim/model'
import type { RewardKind, SimEvent, SimState, Terrain } from '../sim/state'
import { bindButton } from './button'
import { createParticles } from './particles'

const terrainGlyph = { floor: '', goal: '🏁', wall: '🧱', vase: '🏺', broken: '💥' } satisfies Record<Terrain, string>
export const rewardGlyph = { coin: '🪙', cookie: '🍪' } satisfies Record<RewardKind, string>
const robotEffects: Partial<Record<SimEvent['type'], string>> = { moved: 'walk', ate: 'bounce', bumped: 'shake' }
const effectClasses = Object.values(robotEffects)

type EditOverlay = { cursor: Pos; placed: readonly Pos[] }

export function createBoard(root: HTMLElement, { width, height }: Grid, onCell: (pos: Pos) => void) {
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
  const canvas = document.createElement('canvas')
  canvas.className = 'particles'
  canvas.setAttribute('aria-hidden', 'true')
  board.append(...cells.map(({ cell }) => cell), robot, canvas)
  root.replaceChildren(board)
  const particles = createParticles(canvas)

  let breakingMove: { animation: Animation; reveal: () => void } | undefined

  function paint(state: SimState, overlay?: EditOverlay): void {
    icon.classList.remove(...effectClasses)
    // Settle the prior impact before assigning the robot its next destination.
    if (breakingMove?.animation.playState === 'running') breakingMove.animation.finish()
    if (overlay === undefined) {
      breakingMove?.reveal()
    } else {
      breakingMove = undefined
      particles.clear()
    }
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

      if (index === breaking) {
        const shatter = () => {
          paintCell()
          particles.burst((pos.x + 0.5) / width, (pos.y + 0.5) / height)
        }
        if (move === undefined) {
          shatter()
        } else {
          const impact = {
            animation: move,
            reveal() {
              if (breakingMove !== impact) return
              breakingMove = undefined
              shatter()
            },
          }
          breakingMove = impact
          void move.finished.then(impact.reveal, impact.reveal)
        }
      } else {
        paintCell()
      }
      cell.classList.toggle('placed', placed.has(index))
      cell.classList.toggle('cursor', index === cursor)
    }

    const effects = state.events.flatMap(({ type }) => robotEffects[type] ?? [])
    if (effects.length > 0) {
      void icon.offsetWidth // Restart an effect on consecutive ticks.
      icon.classList.add(...effects)
    }
  }

  function cellAt(x: number, y: number): Pos | undefined {
    const cell = document.elementFromPoint(x, y)?.closest<HTMLElement>('.cell')
    if (cell?.parentElement === board) return { x: Number(cell.dataset.x), y: Number(cell.dataset.y) }
  }

  function cellElement(pos: Pos): HTMLButtonElement {
    return cells[cellIndex(pos, width)]!.cell
  }

  return { paint, cellAt, cellElement, focus: () => board.focus() }
}
