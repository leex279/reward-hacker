import { createBoard, rewardGlyph } from '../render/board'
import { bindButton } from '../render/button'
import { placementError, type Level } from '../sim/level'
import { chapter1 } from '../sim/levels'
import { createState, step } from '../sim/state'
import { tuning } from '../sim/tuning'
import { copy, damageLine } from './copy'
import { canGoNext, cue, initialState, reduce, remaining, trayKinds, type Action } from './game'
import './style.css'

const caption = document.getElementById('caption')!
const playfield = document.getElementById('playfield')!
const tray = document.getElementById('tray')!
const ghostHand = document.getElementById('ghost-hand')!
const result = document.getElementById('result')!
const outcomeHeading = document.getElementById('outcome')!
const damage = document.getElementById('damage')!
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
    bindButton(button, () => dispatch({ type: 'select', tile }), (x, y) => {
      const pos = board.cellAt(x, y)
      if (pos !== undefined) dispatch({ type: 'place', tile, pos })
    })
    return { tile, button }
  })

  tray.replaceChildren(...trayButtons.map(({ button }) => button))
  tray.hidden = trayButtons.length === 0
  return { level, board, trayButtons, handPlayed: false }
}

function center(element: HTMLElement): string {
  const { left, top, width, height } = element.getBoundingClientRect()
  return `${left + width / 2}px ${top + height / 2}px`
}

function renderApp(): void {
  const { mode, placements, cursor, selected, outcome } = game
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
  outcomeHeading.textContent = outcome === undefined ? '' : copy.outcomes[outcome]
  damage.textContent = damageLine(game.damage)
  damage.hidden = game.damage === 0
  nextButton.hidden = !canGoNext(chapter1, game)
  renderCue()
}

function renderCue(): void {
  const hint = cue(view.level, game)
  runButton.classList.toggle('cue', hint === 'run')
  const target = hint === 'drag' && !view.handPlayed ? view.level.solutions?.[0]?.[0] : undefined
  const showHand = target !== undefined && placementError(view.level, [target]) === undefined
  if (showHand) {
    const source = view.trayButtons.find(({ tile }) => tile === target.tile)!.button
    ghostHand.style.setProperty('--from', center(source))
    ghostHand.style.setProperty('--to', center(view.board.cellElement(target)))
    ghostHand.style.setProperty('--tile-glyph', `"${rewardGlyph[target.tile]}"`)
  }
  ghostHand.hidden = !showHand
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
      dispatch({ type: 'finish', outcome: sim.status, damage: sim.damage })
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
    const focus = document.activeElement
    if (focus === document.body || playfield.contains(focus)) {
      event.preventDefault()
      if (!event.repeat) dispatch({ type: 'toggleCursor' })
    }
    return
  }
  const action = shortcuts.get(event.key.toLowerCase())
  if (action !== undefined) {
    event.preventDefault()
    dispatch(action)
    if (action.type === 'moveCursor' && game.mode === 'edit') view.board.focus()
  }
})

bindButton(runButton, () => dispatch({ type: game.mode === 'running' ? 'stop' : 'run' }))
editButton.addEventListener('click', () => dispatch({ type: 'edit' }))
nextButton.addEventListener('click', () => dispatch({ type: 'next' }))
ghostHand.addEventListener('animationend', () => {
  view.handPlayed = true
  renderCue()
})
window.addEventListener('resize', renderCue)
window.addEventListener('scroll', renderCue, { passive: true })
renderApp()
