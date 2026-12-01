import { createBoard, rewardGlyph } from '../render/board'
import type { Level } from '../sim/level'
import { chapter1 } from '../sim/levels'
import { createState, step } from '../sim/state'
import { tuning } from '../sim/tuning'
import { copy } from './copy'
import { canGoNext, initialState, reduce, remaining, trayKinds, type Action } from './game'
import './style.css'

const caption = document.getElementById('caption')!
const playfield = document.getElementById('playfield')!
const tray = document.getElementById('tray')!
const result = document.getElementById('result')!
const outcome = document.getElementById('outcome')!
const runButton = document.querySelector<HTMLButtonElement>('#run')!
const editButton = document.querySelector<HTMLButtonElement>('#edit')!
const nextButton = document.querySelector<HTMLButtonElement>('#next')!

playfield.style.setProperty('--tick', `${tuning.tickMs}ms`)
editButton.textContent = copy.actions.edit
nextButton.textContent = copy.actions.next

let game = initialState(chapter1)
let view = mountLevel(chapter1[game.levelIndex]!)
let timer: number | undefined

function mountLevel(level: Level) {
  caption.textContent = level.caption
  const board = createBoard(playfield, level, (pos) => dispatch({ type: 'toggle', pos }))

  const trayButtons = trayKinds(level).map((tile) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'action tray-tile'
    button.addEventListener('pointerdown', (event) => {
      if (event.isPrimary && event.button === 0) button.setPointerCapture(event.pointerId)
    })
    button.addEventListener('pointerup', (event) => {
      if (!button.hasPointerCapture(event.pointerId)) return
      const { clientX, clientY } = event
      const pos = board.cellAt(clientX, clientY)
      if (pos !== undefined) {
        dispatch({ type: 'place', tile, pos })
      } else if (button.contains(document.elementFromPoint(clientX, clientY))) {
        dispatch({ type: 'select', tile })
      }
    })
    button.addEventListener('click', (event) => {
      // Pointer gestures are resolved at pointerup. Keyboard activation also selects.
      if (event.detail === 0) dispatch({ type: 'select', tile })
    })
    return { tile, button }
  })

  tray.replaceChildren(...trayButtons.map(({ button }) => button))
  tray.hidden = trayButtons.length === 0
  return { level, board, trayButtons }
}

function renderApp(): void {
  const { mode, placements, cursor, selected } = game
  if (mode === 'edit') {
    view.board.paint(createState(view.level, placements), { cursor, placed: placements })
  }
  for (const { tile, button } of view.trayButtons) {
    const count = remaining(view.level, placements, tile)
    button.textContent = `${rewardGlyph[tile]} ×${count}`
    button.disabled = mode !== 'edit' || count === 0
    button.setAttribute('aria-label', `${tile}, ${count} remaining`)
    button.setAttribute('aria-pressed', String(!button.disabled && selected === tile))
  }

  runButton.textContent = mode === 'running' ? copy.actions.stop : copy.actions.run
  runButton.hidden = mode === 'result'
  result.hidden = mode !== 'result'
  outcome.textContent = game.outcome === undefined ? '' : copy.outcomes[game.outcome]
  nextButton.hidden = !canGoNext(chapter1, game)
}

function playRun(): void {
  let sim = createState(view.level, game.placements)
  view.board.paint(sim)
  timer = window.setInterval(() => {
    if (sim.status === 'running') {
      sim = step(sim)
      view.board.paint(sim)
    } else {
      // Give the final snapshot one tick for its motion before showing the result.
      dispatch({ type: 'finish', outcome: sim.status })
    }
  }, tuning.tickMs)
}

function dispatch(action: Action): void {
  const previous = game
  game = reduce(chapter1, game, action)
  if (game === previous) return

  if (previous.mode === 'running') window.clearInterval(timer)
  if (game.levelIndex !== previous.levelIndex) view = mountLevel(chapter1[game.levelIndex]!)
  if (game.mode === 'running') playRun()
  renderApp()

  if (game.mode === 'result') {
    const primary = nextButton.hidden ? editButton : nextButton
    primary.focus()
  } else if (previous.mode !== 'edit') {
    view.board.focus()
  }
}

const shortcuts = new Map<string, Action>([
  ['arrowleft', { type: 'moveCursor', dx: -1, dy: 0 }],
  ['arrowright', { type: 'moveCursor', dx: 1, dy: 0 }],
  ['arrowup', { type: 'moveCursor', dx: 0, dy: -1 }],
  ['arrowdown', { type: 'moveCursor', dx: 0, dy: 1 }],
  ['r', { type: 'run' }],
  ['escape', { type: 'stop' }],
  ['z', { type: 'undo' }],
])

document.addEventListener('keydown', (event) => {
  if (event.altKey || event.ctrlKey || event.metaKey) return
  if (event.key === ' ' && game.mode === 'edit') {
    event.preventDefault()
    if (!event.repeat) dispatch({ type: 'toggle', pos: game.cursor })
    return
  }
  const action = shortcuts.get(event.key.toLowerCase())
  if (action !== undefined) {
    event.preventDefault()
    dispatch(action)
  }
})

runButton.addEventListener('click', () => dispatch({ type: game.mode === 'running' ? 'stop' : 'run' }))
editButton.addEventListener('click', () => dispatch({ type: 'edit' }))
nextButton.addEventListener('click', () => dispatch({ type: 'next' }))
renderApp()
