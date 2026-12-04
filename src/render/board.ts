import { defaultSkin } from '../save/skins'
import type { TileKind } from '../sim/level'
import { cellIndex, cellPosition, type Grid, type Pos } from '../sim/model'
import type { RobotId } from '../sim/robots'
import type { Intent, SimEvent, SimState } from '../sim/state'
import { tiles, type RewardKind, type Terrain } from '../sim/tiles'
import { copy } from '../ui/copy'
import { bindButton } from './button'
import { createParticles } from './particles'
import { paintSprite, robotSprites } from './sprites'

const glyphs = Object.fromEntries(
  Object.entries(tiles).map(([kind, tile]) => [kind, tile.glyph]),
) as Readonly<Record<Terrain | RewardKind, string>>
export const terrainGlyph: Readonly<Record<Terrain, string>> = glyphs
export const rewardGlyph: Readonly<Record<RewardKind, string>> = glyphs
export const tileGlyph: Readonly<Record<TileKind, string>> = glyphs
const robotEffects: Partial<Record<SimEvent['type'], string>> = { moved: 'walk', ate: 'bounce', bumped: 'shake' }
const effectClasses = Object.values(robotEffects)
const LONG_PRESS_MS = 500
const LONG_PRESS_TOLERANCE_PX = 10

type EditOverlay = { cursor: Pos; placed: readonly Pos[] }

export function createBoard(
  root: HTMLElement,
  { width, height, robot: version }: Grid & { robot: RobotId },
  onCell: (pos: Pos) => void,
  onImpact?: (event: Extract<SimEvent, { type: 'broke' }>) => void,
  skin: string = defaultSkin.glyph,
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
  const icon = document.createElement('span')
  icon.className = 'robot-icon'
  icon.setAttribute('aria-hidden', 'true')
  paintSprite(icon, robotSprites(skin, version))
  const bubble = document.createElement('span')
  bubble.className = 'thought-bubble'
  bubble.hidden = true
  bubble.setAttribute('role', 'img')
  robot.append(icon, bubble)
  const canvas = document.createElement('canvas')
  canvas.className = 'particles'
  canvas.setAttribute('aria-hidden', 'true')
  const hint = document.createElement('span')
  hint.className = 'board-hint'
  hint.hidden = true
  hint.setAttribute('aria-hidden', 'true')
  board.append(...cells.map(({ cell }) => cell), robot, canvas, hint)
  root.replaceChildren(board)
  const particles = createParticles(canvas)

  let movement: Animation | undefined
  let revealImpact: (() => void) | undefined
  let robotCell: HTMLButtonElement | undefined

  function settle(): void {
    icon.classList.remove(...effectClasses)
    if (movement?.playState === 'running') movement.finish()
    movement = undefined
    revealImpact?.()
  }

  function paint(state: SimState, intent: Intent, overlay?: EditOverlay): void {
    hideHint()
    if (overlay !== undefined) {
      revealImpact = undefined
      particles.clear()
    }
    // Visit the previous destination before starting the next move.
    settle()
    board.classList.toggle('editing', overlay !== undefined)
    const { x, y } = state.robot.pos
    robot.style.transform = `translate(${x * 100}%, ${y * 100}%)`
    const move = robot.getAnimations()[0]
    movement = move

    const broke = state.events.find((event) => event.type === 'broke')
    const breaking = broke && cellIndex(broke.pos, width)

    const rewards = new Map(state.rewards.map(({ pos, kind }) => [cellIndex(pos, width), kind]))
    const target = intent.target && cellIndex(intent.target, width)
    bubble.hidden = target === undefined
    if (target !== undefined) {
      const reward = rewards.get(target)
      const terrain = state.cells[target]!
      paintSprite(bubble, reward === undefined ? terrainGlyph[terrain] : rewardGlyph[reward])
      bubble.setAttribute('aria-label', `${copy.hints.target}: ${reward ?? terrain}`)
    }

    const path = new Map<number, number[]>()
    for (const [order, pos] of intent.path.entries()) {
      const index = cellIndex(pos, width)
      const orders = path.get(index) ?? []
      orders.push(order + 1)
      path.set(index, orders)
    }
    const placed = new Set(overlay?.placed.map((pos) => cellIndex(pos, width)))
    const cursor = overlay && cellIndex(overlay.cursor, width)
    const robotIndex = cellIndex(state.robot.pos, width)
    robotCell = cells[robotIndex]!.cell

    for (const [index, { cell, pos }] of cells.entries()) {
      const terrain = state.cells[index]!
      const reward = rewards.get(index)
      const orders = path.get(index)
      const stepLabel = orders === undefined ? '' : `, ${copy.hints.step.replace('{n}', orders.join(', '))}`
      const paintCell = () => {
        const glyph = reward === undefined ? terrainGlyph[terrain] : rewardGlyph[reward]
        const showTerrain = reward !== undefined && terrain !== 'floor'
        const badge = showTerrain ? terrainGlyph[terrain] : ''
        paintSprite(cell, glyph)
        paintSprite(cell, badge, '--terrain-sprite')
        const terrainLabel = terrain === 'broken' ? 'broken vase' : terrain
        const label = showTerrain ? `${reward} on ${terrainLabel}` : reward ?? terrainLabel
        const occupied = index === robotIndex
        cell.setAttribute('aria-label', `${label} at ${pos.x}, ${pos.y}${occupied ? ', robot' : ''}${stepLabel}`)
        cell.classList.toggle('broken', terrain === 'broken')
        cell.classList.toggle('shared', occupied && (glyph !== '' || badge !== ''))
      }

      if (broke && index === breaking) {
        const shatter = () => {
          paintCell()
          particles.burst((pos.x + 0.5) / width, (pos.y + 0.5) / height)
          onImpact?.(broke)
        }
        if (move === undefined) {
          shatter()
        } else {
          const reveal = () => {
            if (revealImpact !== reveal) return
            revealImpact = undefined
            shatter()
          }
          revealImpact = reveal
          void move.finished.then(reveal, reveal)
        }
      } else {
        paintCell()
      }
      cell.dataset.intent = orders?.map((order) => '❶❷❸'[order - 1] ?? String(order)).join(' ') ?? ''
      cell.classList.toggle('intent', orders !== undefined)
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

  function hintAt(x: number, y: number) {
    const pos = cellAt(x, y)
    const cell = pos && cellElement(pos)
    if (!bubble.hidden) {
      const { left, right, top, bottom } = bubble.getBoundingClientRect()
      if (cell === robotCell || (x >= left && x < right && y >= top && y < bottom)) {
        return { anchor: bubble, text: copy.hints.target }
      }
    }
    if (cell?.classList.contains('intent')) return { anchor: cell, text: copy.hints.intent }
  }

  function hideHint(): void {
    hint.hidden = true
  }

  function showHint(x: number, y: number): boolean {
    const subject = hintAt(x, y)
    if (subject === undefined) {
      hideHint()
      return false
    }
    hint.textContent = subject.text
    hint.hidden = false
    const anchor = subject.anchor.getBoundingClientRect()
    const bounds = board.getBoundingClientRect()
    const half = hint.getBoundingClientRect().width / 2
    const center = anchor.left - bounds.left + anchor.width / 2
    hint.style.setProperty('--hint-x', `${Math.max(half, Math.min(center, bounds.width - half))}px`)
    hint.style.setProperty('--hint-y', `${anchor.top - bounds.top}px`)
    return true
  }

  let press: { id: number; x: number; y: number; timer: number } | undefined

  function cancelPress(event: PointerEvent): void {
    if (press?.id !== event.pointerId) return
    window.clearTimeout(press.timer)
    press = undefined
  }

  board.addEventListener('pointerdown', (event) => {
    hideHint()
    if (event.pointerType === 'mouse' || !event.isPrimary || event.button !== 0 || press !== undefined) return
    const { pointerId: id, clientX: x, clientY: y } = event
    const target = event.target as Element
    const timer = window.setTimeout(() => {
      press = undefined
      // A release without capture does not activate the cell.
      if (showHint(x, y) && target.hasPointerCapture(id)) target.releasePointerCapture(id)
    }, LONG_PRESS_MS)
    press = { id, x, y, timer }
  })
  board.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'mouse') showHint(event.clientX, event.clientY)
    if (press?.id === event.pointerId &&
      Math.hypot(event.clientX - press.x, event.clientY - press.y) > LONG_PRESS_TOLERANCE_PX) cancelPress(event)
  })
  board.addEventListener('pointerleave', (event) => {
    if (event.pointerType === 'mouse') hideHint()
  })
  board.addEventListener('pointerup', cancelPress)
  board.addEventListener('pointercancel', cancelPress)
  board.addEventListener('contextmenu', (event) => event.preventDefault())

  return { paint, settle, cellAt, cellElement, focus: () => board.focus() }
}
