import { createBoard, rewardGlyph } from '../render/board'
import { bindButton } from '../render/button'
import { loadSave, openStore } from '../save/save'
import { activeSkin, skins, totalStars, unlockedSkins } from '../save/skins'
import { placementError, type Level } from '../sim/level'
import { chapter1 } from '../sim/levels'
import type { StarResult } from '../sim/stars'
import { createState, preview } from '../sim/state'
import { tuning } from '../sim/tuning'
import { copy, damageLine } from './copy'
import { createFeedback } from './feedback'
import { canGoNext, cue, initialState, reduce, remaining, tickMs, trayKinds, type Action, type GameState } from './game'
import './style.css'

const levelsPanel = document.getElementById('levels')!
const levelList = document.getElementById('level-list')!
const skinPicker = document.getElementById('skins')!
const gamePanel = document.getElementById('game')!
const caption = document.getElementById('caption')!
const playfield = document.getElementById('playfield')!
const tray = document.getElementById('tray')!
const ghostHand = document.getElementById('ghost-hand')!
const result = document.getElementById('result')!
const outcomeHeading = document.getElementById('outcome')!
const damage = document.getElementById('damage')!
const starsEarned = document.getElementById('stars-earned')!
const shareStatus = document.getElementById('share-status')!
const runButton = document.querySelector<HTMLButtonElement>('#run')!
const editLevelsButton = document.querySelector<HTMLButtonElement>('#edit-levels')!
const stepButton = document.querySelector<HTMLButtonElement>('#step')!
const stopButton = document.querySelector<HTMLButtonElement>('#stop')!
const speedButton = document.querySelector<HTMLButtonElement>('#speed')!
const shareButton = document.querySelector<HTMLButtonElement>('#share')!
const editButton = document.querySelector<HTMLButtonElement>('#edit')!
const resultLevelsButton = document.querySelector<HTMLButtonElement>('#result-levels')!
const nextButton = document.querySelector<HTMLButtonElement>('#next')!
const muteButton = document.querySelector<HTMLButtonElement>('#mute')!

const feedback = createFeedback()
document.getElementById('chapter')!.textContent = copy.chapter
document.getElementById('skin-label')!.textContent = copy.skins.label
stepButton.textContent = copy.actions.step
stopButton.textContent = copy.actions.stop
shareButton.textContent = copy.actions.share
editButton.textContent = copy.actions.edit
nextButton.textContent = copy.actions.next
muteButton.setAttribute('aria-label', copy.actions.mute)

const levelIds = chapter1.map(({ id }) => id)
const save = await loadSave(await openStore(), levelIds)

function progressIndex(): number {
  return Math.max(0, levelIds.indexOf(save.data.progress.current))
}

// First launch opens directly on L1 so the first Run takes one tap (spec §5).
const hasProgress = Object.keys(save.data.stars).length > 0
let game = initialState(chapter1, progressIndex(), hasProgress ? 'select' : 'edit')
let view = mountLevel(chapter1[game.levelIndex]!)
let timer: number | undefined
let preparedShare: (() => Promise<boolean>) | undefined

const levelEntries = chapter1.map((level, levelIndex) => {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'action level-entry'
  button.addEventListener('click', () => dispatch({ type: 'open', levelIndex }))

  const name = document.createElement('span')
  name.textContent = level.name
  const stars = document.createElement('span')
  stars.className = 'stars'
  stars.setAttribute('role', 'img')
  button.append(name, stars)
  return { button, stars, level }
})
levelList.replaceChildren(...levelEntries.map(({ button }) => button))

const skinEntries = skins.map((skin) => {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'action skin-option'
  button.addEventListener('click', async () => {
    await save.setSkin(skin.id)
    renderLevels()
  })

  const glyph = document.createElement('span')
  glyph.textContent = skin.glyph
  const cost = document.createElement('small')
  const required = String(skin.requiredStars)
  const lockedLabel = copy.skins.locked.replace('{n}', required)
  cost.textContent = copy.skins.cost.replace('{n}', required)
  button.append(glyph, cost)
  return { button, cost, lockedLabel, skin }
})
skinPicker.replaceChildren(...skinEntries.map(({ button }) => button))

function mountLevel(level: Level) {
  caption.textContent = level.caption
  const robotGlyph = activeSkin(save.data).glyph
  const board = createBoard(
    playfield, level,
    (pos) => dispatch({ type: 'toggle', pos }),
    (impact) => feedback.play([impact]),
    robotGlyph,
  )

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
  return { level, board, robotGlyph, trayButtons, handPlayed: false }
}

function center(element: HTMLElement): string {
  const { left, top, width, height } = element.getBoundingClientRect()
  return `${left + width / 2}px ${top + height / 2}px`
}

function renderStars(element: HTMLElement, stars: StarResult['stars']): void {
  element.textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars)
  element.setAttribute('aria-label', copy.stars.replace('{n}', String(stars)))
}

function renderLevels(): void {
  const current = progressIndex()
  for (const [index, { button, stars, level }] of levelEntries.entries()) {
    button.setAttribute('aria-current', String(index === current))
    renderStars(stars, save.data.stars[level.id] ?? 0)
  }
  const available = unlockedSkins(totalStars(save.data.stars))
  const active = activeSkin(save.data)
  for (const { button, cost, lockedLabel, skin } of skinEntries) {
    const locked = !available.includes(skin)
    button.disabled = locked
    button.setAttribute('aria-pressed', String(skin === active))
    button.setAttribute('aria-label', locked ? lockedLabel : skin.name)
    cost.hidden = !locked
  }
}

function renderApp(previous?: GameState): void {
  const { mode, speed, placements, cursor, selected, sim, auto, outcome } = game
  levelsPanel.hidden = mode !== 'select'
  gamePanel.hidden = mode === 'select'
  if (mode === 'select') renderLevels()

  const speedLabel = copy.actions[`speed${speed}`]
  speedButton.textContent = speedLabel
  speedButton.setAttribute('aria-label', `Speed ${speedLabel}`)
  speedButton.setAttribute('aria-pressed', String(speed === 2))

  if (mode !== 'select' && (mode === 'edit' || sim !== previous?.sim)) {
    const snapshot = sim ?? createState(view.level, placements)
    const overlay = mode === 'edit' ? { cursor, placed: placements } : undefined
    view.board.paint(snapshot, preview(snapshot, 3), overlay)
    if (sim !== undefined) {
      feedback.play(sim.events.filter(({ type }) => type !== 'broke' && type !== 'finished'))
    }
  }
  for (const { tile, button } of view.trayButtons) {
    const count = remaining(view.level, placements, tile)
    button.textContent = `${rewardGlyph[tile]} ×${count}`
    button.disabled = mode !== 'edit' || count === 0
    button.setAttribute('aria-label', `${tile}, ${count} remaining`)
    button.setAttribute('aria-pressed', String(!button.disabled && selected === tile))
  }

  const finished = outcome !== undefined
  editLevelsButton.hidden = mode !== 'edit'
  runButton.textContent = auto ? copy.actions.stop : copy.actions.run
  runButton.hidden = finished
  stepButton.hidden = finished
  stopButton.hidden = mode !== 'running' || auto
  result.hidden = !finished
  outcomeHeading.textContent = outcome === undefined ? '' : copy.outcomes[outcome]
  const vaseCount = finished ? sim.damage : 0
  damage.textContent = damageLine(vaseCount)
  damage.hidden = vaseCount === 0
  starsEarned.hidden = mode !== 'complete'
  if (mode === 'complete') {
    renderStars(starsEarned, game.stars.stars)
  } else {
    starsEarned.textContent = ''
    starsEarned.removeAttribute('aria-label')
  }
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

function renderMute(): void {
  const muted = feedback.muted()
  muteButton.textContent = muted ? `${copy.actions.mute} · ${copy.soundOff}` : copy.actions.mute
  muteButton.setAttribute('aria-pressed', String(muted))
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
  if (action.type === 'run' || action.type === 'step') feedback.unlock()

  if (game.mode === 'complete' && previous.mode !== 'complete' && game.stars.stars !== 0) {
    void save.recordStars(view.level.id, game.stars.stars).then(() => {
      if (game.mode === 'select') renderLevels()
    })
  }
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
  if (previous.mode === 'select' || game.levelIndex !== previous.levelIndex) {
    view = mountLevel(chapter1[game.levelIndex]!)
  }
  renderApp(previous)

  if (game.mode === previous.mode) return
  if (previous.outcome !== undefined) {
    preparedShare = undefined
    shareButton.textContent = copy.actions.share
    shareButton.removeAttribute('aria-disabled')
    shareStatus.textContent = ''
  }
  if (game.mode === 'select') {
    levelEntries[progressIndex()]!.button.focus()
  } else if (game.outcome !== undefined) {
    feedback.play(game.sim.events.filter(({ type }) => type === 'finished'))
    if (document.activeElement === speedButton) return
    const primary = nextButton.hidden ? (game.mode === 'complete' ? resultLevelsButton : editButton) : nextButton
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
  if (game.mode === 'select' || event.altKey || event.ctrlKey || event.metaKey) return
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
bindButton(muteButton, () => {
  feedback.toggleMute()
  feedback.unlock()
  renderMute()
})
// Step and Stop can rearrange the controls. Wait for the native click to activate them.
stepButton.addEventListener('click', () => dispatch({ type: 'step' }))
stopButton.addEventListener('click', () => dispatch({ type: 'stop' }))
bindButton(speedButton, () => dispatch({ type: 'toggleSpeed' }))
shareButton.addEventListener('click', async () => {
  if (game.outcome === undefined || shareButton.getAttribute('aria-disabled') === 'true') return
  const { sim, placements } = game
  const { level, robotGlyph } = view
  shareButton.setAttribute('aria-disabled', 'true')

  let label = copy.actions.share
  try {
    let share = preparedShare
    if (share === undefined) {
      shareButton.textContent = copy.actions.sharePreparing
      const { prepareReplay } = await import('../share/replay')
      share = await prepareReplay(level, placements, robotGlyph)
      if (game.sim !== sim) return
      preparedShare = share
    }
    if (!await share()) label = copy.actions.shareReady
  } catch {
    label = copy.actions.shareRetry
  } finally {
    if (game.sim === sim) {
      shareButton.textContent = label
      shareButton.removeAttribute('aria-disabled')
      shareStatus.textContent = label === copy.actions.share ? '' : label
    }
  }
})
for (const button of [editLevelsButton, resultLevelsButton]) {
  button.textContent = copy.actions.levels
  button.addEventListener('click', async () => {
    await save.refresh()
    dispatch({ type: 'levels' })
  })
}
editButton.addEventListener('click', () => dispatch({ type: 'edit' }))
nextButton.addEventListener('click', () => dispatch({ type: 'next' }))
ghostHand.addEventListener('animationend', () => {
  view.handPlayed = true
  renderCue()
})
window.addEventListener('resize', renderCue)
window.addEventListener('scroll', renderCue, { passive: true })
renderMute()
renderApp()
