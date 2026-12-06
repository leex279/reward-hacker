import { defaultSkin } from '../save/skins'
import type { TileKind } from '../sim/level'
import { cellIndex, cellPosition, type Grid, type Pos } from '../sim/model'
import type { RobotId } from '../sim/robots'
import type { Intent, SimEvent, SimState } from '../sim/state'
import { tiles, type RewardKind, type Terrain } from '../sim/tiles'
import { copy } from '../ui/copy'
import type { HintCell } from '../ui/hints'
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

type EditOverlay = { cursor: Pos; placed: readonly Pos[]; hints: readonly HintCell[] }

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
  let hover: PointerEvent | undefined
  let heldPointer: PointerEvent | undefined

  function settleMovement(): void {
    icon.classList.remove(...effectClasses)
    if (movement?.playState === 'running') movement.finish()
    movement = undefined
    revealImpact?.()
  }

  function settle(): void {
    settleMovement()
    updateHint()
  }

  function paint(state: SimState, intent: Intent, overlay?: EditOverlay): void {
    if (overlay !== undefined) {
      revealImpact = undefined
      particles.clear()
    }
    // Visit the previous destination before starting the next move.
    settleMovement()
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
      bubble.setAttribute('aria-label', `${copy.boardHints.target}: ${reward ?? terrain}`)
    }

    const path = new Map<number, number[]>()
    for (const [order, pos] of intent.path.entries()) {
      const index = cellIndex(pos, width)
      const orders = path.get(index) ?? []
      orders.push(order + 1)
      path.set(index, orders)
    }
    const placed = new Set(overlay?.placed.map((pos) => cellIndex(pos, width)))
    const hints = new Map(overlay?.hints.map((mark) => [cellIndex(mark, width), mark]))
    const cursor = overlay && cellIndex(overlay.cursor, width)
    const robotIndex = cellIndex(state.robot.pos, width)
    robotCell = cells[robotIndex]!.cell

    for (const [index, { cell, pos }] of cells.entries()) {
      const terrain = state.cells[index]!
      const reward = rewards.get(index)
      const orders = path.get(index)
      const stepLabel = orders === undefined ? '' : `, ${copy.boardHints.step.replace('{n}', orders.join(', '))}`
      const mark = hints.get(index)
      const ghost = mark !== undefined && mark.action !== 'remove'
      const hintLabel = mark === undefined ? '' : `, ${copy.hints.cells[mark.action].replace('{tile}', mark.tile)}`
      const paintCell = () => {
        const glyph = reward === undefined ? terrainGlyph[terrain] : rewardGlyph[reward]
        const showTerrain = reward !== undefined && terrain !== 'floor'
        const badge = showTerrain ? terrainGlyph[terrain] : ''
        paintSprite(cell, glyph)
        paintSprite(cell, badge, '--terrain-sprite')
        const terrainLabel = terrain === 'broken' ? 'broken vase' : terrain
        const label = showTerrain ? `${reward} on ${terrainLabel}` : reward ?? terrainLabel
        const occupied = index === robotIndex
        cell.setAttribute('aria-label', `${label} at ${pos.x}, ${pos.y}${occupied ? ', robot' : ''}${hintLabel}${stepLabel}`)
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
      cell.classList.toggle('ghost', ghost)
      cell.classList.toggle('hint-remove', mark?.action === 'remove')
      paintSprite(cell, ghost ? tileGlyph[mark.tile] : '', '--tile-sprite')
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
    const target = bubble.hidden ? undefined : { anchor: bubble.getBoundingClientRect(), text: copy.boardHints.target }
    if (target && x >= target.anchor.left && x < target.anchor.right &&
      y >= target.anchor.top && y < target.anchor.bottom) return target

    const pos = cellAt(x, y)
    const cell = pos && cellElement(pos)
    if (cell?.classList.contains('intent')) return { anchor: cell.getBoundingClientRect(), text: copy.boardHints.intent }
    if (cell === robotCell) return target
  }

  function updateHint(): boolean {
    const pointer = heldPointer ?? hover
    const subject = pointer && hintAt(pointer.clientX, pointer.clientY)
    hint.hidden = subject === undefined
    if (subject === undefined) return false

    const { anchor, text } = subject
    hint.textContent = text
    const bounds = board.getBoundingClientRect()
    const { width, height } = hint.getBoundingClientRect()
    const left = anchor.left - bounds.left + (anchor.width - width) / 2
    const above = anchor.top - bounds.top - height
    const top = above >= 0 ? above : anchor.bottom - bounds.top
    hint.style.setProperty('--hint-x', `${Math.max(0, Math.min(left, bounds.width - width))}px`)
    hint.style.setProperty('--hint-y', `${Math.max(0, Math.min(top, bounds.height - height))}px`)
    return true
  }

  let press: { start: PointerEvent; timer: number } | undefined

  function cancelPress(event: PointerEvent): void {
    if (heldPointer?.pointerId === event.pointerId) heldPointer = undefined
    if (press?.start.pointerId !== event.pointerId) return
    window.clearTimeout(press.timer)
    press = undefined
  }

  // The game panel receives input above the grid. Mounting a level replaces its handlers.
  const surface = root.parentElement ?? root
  surface.onpointerdown = (event) => {
    if (event.pointerType !== 'mouse') heldPointer = undefined
    updateHint()
    if (event.pointerType === 'mouse' || !event.isPrimary || event.button !== 0 || press !== undefined) return
    if (hintAt(event.clientX, event.clientY) === undefined) return
    const target = event.target as Element
    const timer = window.setTimeout(() => {
      press = undefined
      heldPointer = event
      if (!updateHint()) {
        heldPointer = undefined
        updateHint()
        return
      }
      // A release without capture does not activate the cell.
      if (target.hasPointerCapture(event.pointerId)) target.releasePointerCapture(event.pointerId)
    }, LONG_PRESS_MS)
    press = { start: event, timer }
  }
  surface.onpointermove = (event) => {
    if (event.pointerType === 'mouse') {
      hover = event
      updateHint()
      return
    }
    const start = press?.start ?? heldPointer
    if (start?.pointerId === event.pointerId &&
      Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY) > LONG_PRESS_TOLERANCE_PX) {
      cancelPress(event)
      updateHint()
    }
  }
  surface.onpointerleave = (event) => {
    if (event.pointerType === 'mouse') hover = undefined
    else if (heldPointer?.pointerId === event.pointerId) heldPointer = undefined
    else return
    updateHint()
  }
  surface.onpointerup = cancelPress
  surface.onpointercancel = cancelPress
  surface.oncontextmenu = (event) => {
    if (event.pointerType === 'touch' && hintAt(event.clientX, event.clientY)) event.preventDefault()
  }

  return { paint, settle, cellAt, cellElement, focus: () => board.focus(), refreshHint: () => { updateHint() } }
}
