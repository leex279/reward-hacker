import { createBoard, rewardGlyph } from '../render/board'
import { bindButton } from '../render/button'
import { placementError, type Level } from '../sim/level'
import { chapter1 } from '../sim/levels'
import { createState, preview } from '../sim/state'
import { tuning } from '../sim/tuning'
import { copy, damageLine } from './copy'
import { canGoNext, cue, initialState, reduce, remaining, tickMs, trayKinds, type Action, type GameState } from './game'
import './style.css'

const caption = document.getElementById('caption')!
const playfield = document.getElementById('playfield')!
const tray = document.getElementById('tray')!
const ghostHand = document.getElementById('ghost-hand')!
const result = document.getElementById('result')!
const outcomeHeading = document.getElementById('outcome')!
const damage = document.getElementById('damage')!
const runButton = document.querySelector<HTMLButtonElement>('#run')!
const stepButton = document.querySelector<HTMLButtonElement>('#step')!
const stopButton = document.querySelector<HTMLButtonElement>('#stop')!
const speedButton = document.querySelector<HTMLButtonElement>('#speed')!
const shareButton = document.querySelector<HTMLButtonElement>('#share')!
const editButton = document.querySelector<HTMLButtonElement>('#edit')!
const nextButton = document.querySelector<HTMLButtonElement>('#next')!

stepButton.textContent = copy.actions.step
stopButton.textContent = copy.actions.stop
editButton.textContent = copy.actions.edit
nextButton.textContent = copy.actions.next

let game = initialState(chapter1)
let view = mountLevel(chapter1[game.levelIndex]!)
let timer: number | undefined
let preparedReplay: Awaited<ReturnType<typeof import('../share/replay').prepareReplay>> | undefined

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

function renderApp(previous?: GameState): void {
  const { mode, speed, placements, cursor, selected, sim, auto, outcome } = game
  const speedLabel = copy.actions[`speed${speed}`]
  speedButton.textContent = speedLabel
  speedButton.setAttribute('aria-label', `Speed ${speedLabel}`)
  speedButton.setAttribute('aria-pressed', String(speed === 2))

  if (mode === 'edit' || sim !== previous?.sim) {
    const snapshot = sim ?? createState(view.level, placements)
    const overlay = mode === 'edit' ? { cursor, placed: placements } : undefined
    view.board.paint(snapshot, preview(snapshot, 3), overlay)
  }
  for (const { tile, button } of view.trayButtons) {
    const count = remaining(view.level, placements, tile)
    button.textContent = `${rewardGlyph[tile]} ×${count}`
    button.disabled = mode !== 'edit' || count === 0
    button.setAttribute('aria-label', `${tile}, ${count} remaining`)
    button.setAttribute('aria-pressed', String(!button.disabled && selected === tile))
  }

  runButton.textContent = auto ? copy.actions.stop : copy.actions.run
  runButton.hidden = mode === 'result'
  stepButton.hidden = mode === 'result'
  stopButton.hidden = mode !== 'running' || auto
  result.hidden = mode !== 'result'
  outcomeHeading.textContent = outcome === undefined ? '' : copy.outcomes[outcome]
  const vaseCount = mode === 'result' ? sim.damage : 0
  damage.textContent = damageLine(vaseCount)
  damage.hidden = vaseCount === 0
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

function finishTick(): void {
  timer = undefined
  view.board.settle()
  if (game.auto) dispatch({ type: 'tick' })
}

function dispatch(action: Action): void {
  const previous = game
  game = reduce(chapter1, game, action)
  if (game === previous) return

  const newSnapshot = game.sim !== previous.sim
  if (newSnapshot) {
    window.clearTimeout(timer)
    timer = undefined
  }
  // A paused step settles at the same boundary a Run would advance from.
  if (timer === undefined && (game.auto || (newSnapshot && game.sim !== undefined))) {
    const duration = tickMs(tuning.tickMs, game)
    playfield.style.setProperty('--tick', `${duration}ms`)
    timer = window.setTimeout(finishTick, duration)
  }
  if (game.levelIndex !== previous.levelIndex) view = mountLevel(chapter1[game.levelIndex]!)
  renderApp(previous)

  if (game.mode === previous.mode) return
  if (previous.mode === 'result') preparedReplay = undefined
  if (game.mode === 'result') {
    shareButton.textContent = copy.actions.share
    shareButton.disabled = false
    if (document.activeElement === speedButton) return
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
  ['s', { type: 'step' }],
  ['escape', { type: 'stop' }],
  ['z', { type: 'undo' }],
])

document.addEventListener('keydown', (event) => {
  if (event.altKey || event.ctrlKey || event.metaKey) return
  // Focus can move from Step to a result button on the terminal press.
  if (event.key === 'Enter' && event.repeat) {
    event.preventDefault()
    return
  }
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
    if (action.type === 'step' && event.repeat) return
    dispatch(action)
    if (action.type === 'moveCursor' && game.mode === 'edit') view.board.focus()
  }
})

bindButton(runButton, () => dispatch({ type: game.auto ? 'stop' : 'run' }))
// Step and Stop can rearrange the controls. Wait for the native click to activate them.
stepButton.addEventListener('click', () => dispatch({ type: 'step' }))
stopButton.addEventListener('click', () => dispatch({ type: 'stop' }))
bindButton(speedButton, () => dispatch({ type: 'toggleSpeed' }))
shareButton.addEventListener('click', async () => {
  if (game.mode !== 'result') return
  const { sim, placements } = game
  const { level } = view
  shareButton.disabled = true

  let label = copy.actions.share
  try {
    let replay = preparedReplay
    if (replay === undefined) {
      shareButton.textContent = copy.actions.sharePreparing
      const { prepareReplay } = await import('../share/replay')
      replay = await prepareReplay(level, placements)
      if (game.sim !== sim) return
      preparedReplay = replay
    }
    if (!await replay.deliver()) label = copy.actions.shareReady
  } catch {
    label = copy.actions.shareRetry
  } finally {
    if (game.sim === sim) {
      shareButton.textContent = label
      shareButton.disabled = false
    }
  }
})
editButton.addEventListener('click', () => dispatch({ type: 'edit' }))
nextButton.addEventListener('click', () => dispatch({ type: 'next' }))
ghostHand.addEventListener('animationend', () => {
  view.handPlayed = true
  renderCue()
})
window.addEventListener('resize', renderCue)
window.addEventListener('scroll', renderCue, { passive: true })
renderApp()
