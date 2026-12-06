import { portal } from '../portal/portal'
import { createBoard, tileGlyph } from '../render/board'
import { bindButton } from '../render/button'
import { paintSprite } from '../render/sprites'
import { failedRuns, hintProgress, isCleared, isSolved, lockingChapter } from '../save/progress'
import { loadSave, openStore } from '../save/save'
import { activeSkin, nextSkin, skins, totalStars, unlockedSkins } from '../save/skins'
import { placementError, type Level } from '../sim/level'
import { chapters, levels } from '../sim/levels'
import { maxStars, MAX_STARS, type StarResult } from '../sim/stars'
import { createState, preview } from '../sim/state'
import { tuning } from '../sim/tuning'
import {
  bonusLine, copy, levelHeading, lockLine, outcomeLine, resultLines, skinProgressLine,
  starConditions, starTotalLabel, starTotalLine, tileLabel, type StarCondition,
} from './copy'
import { createFeedback } from './feedback'
import { canGoNext, canReset, cue, initialState, reduce, remaining, tickMs, trayKinds, type Action, type GameState } from './game'
import { hintUnlocked, hintView, nextHint, takeHint } from './hints'
import './style.css'

const levelsPanel = document.getElementById('levels')!
const starTotal = document.getElementById('star-total')!
const chapterList = document.getElementById('chapter-list')!
const skinPicker = document.getElementById('skins')!
const skinProgress = document.getElementById('skin-progress')!
const gamePanel = document.getElementById('game')!
const levelTitle = document.getElementById('level-title')!
const starCount = document.getElementById('star-count')!
const ruleText = document.getElementById('rule-text')!
const newRuleTag = document.getElementById('new-rule')!
const caption = document.getElementById('caption')!
const bonus = document.getElementById('bonus')!
const playfield = document.getElementById('playfield')!
const tray = document.getElementById('tray')!
const ghostHand = document.getElementById('ghost-hand')!
const result = document.getElementById('result')!
const outcomeHeading = document.getElementById('outcome')!
const explanation = document.getElementById('explanation')!
const damage = document.getElementById('damage')!
const starsEarned = document.getElementById('stars-earned')!
const starConditionList = document.getElementById('star-conditions')!
const revealedNote = document.getElementById('revealed-note')!
const teaser = document.getElementById('teaser')!
const shareStatus = document.getElementById('share-status')!
const runButton = document.querySelector<HTMLButtonElement>('#run')!
const hintButton = document.querySelector<HTMLButtonElement>('#hint')!
const editLevelsButton = document.querySelector<HTMLButtonElement>('#edit-levels')!
const stepButton = document.querySelector<HTMLButtonElement>('#step')!
const stopButton = document.querySelector<HTMLButtonElement>('#stop')!
const resetButton = document.querySelector<HTMLButtonElement>('#reset')!
const speedButton = document.querySelector<HTMLButtonElement>('#speed')!
const shareButton = document.querySelector<HTMLButtonElement>('#share')!
const editButton = document.querySelector<HTMLButtonElement>('#edit')!
const resultResetButton = document.querySelector<HTMLButtonElement>('#result-reset')!
const resultLevelsButton = document.querySelector<HTMLButtonElement>('#result-levels')!
const nextButton = document.querySelector<HTMLButtonElement>('#next')!
const muteButton = document.querySelector<HTMLButtonElement>('#mute')!

const feedback = createFeedback()
document.getElementById('levels-title')!.textContent = copy.levelsTitle
document.getElementById('skin-label')!.textContent = copy.skins.label
newRuleTag.textContent = copy.newRule
stepButton.textContent = copy.actions.step
stopButton.textContent = copy.actions.stop
shareButton.textContent = copy.actions.share
editButton.textContent = copy.actions.edit
nextButton.textContent = copy.actions.next
muteButton.setAttribute('aria-label', copy.actions.mute)
paintSprite(ghostHand, 'hand')

const levelIds = levels.map(({ id }) => id)
const campaignStarMax = levels.reduce((total, level) => total + maxStars(level), 0)
const save = await loadSave(await openStore(), levelIds)

function progressIndex(): number {
  return Math.max(0, levelIds.indexOf(save.data.progress.current))
}

// First launch opens directly on L1 so the first Run takes one tap (spec §5).
const hasProgress = Object.keys(save.data.stars).length > 0
let game = initialState(levels, progressIndex(), hasProgress ? 'select' : 'edit')
let view = mountLevel(levels[game.levelIndex]!)
let timer: number | undefined
// A new win belongs to its result card and the Levels visit from it.
let newWinChapterIndex: number | undefined
let recordedWin: { score: StarResult; revealed: boolean } | undefined
let resultWrite: Promise<void> | undefined
let preparedShare: (() => Promise<boolean>) | undefined

const chapterEntries = chapters.map((chapter, chapterIndex) => {
  const section = document.createElement('section')
  section.className = 'chapter'
  section.dataset.chapter = chapter.id
  const header = document.createElement('header')
  header.className = 'chapter-heading'
  const title = document.createElement('h2')
  title.id = `${chapter.id}-title`
  title.textContent = copy.chapters[chapter.id].title
  section.setAttribute('aria-labelledby', title.id)
  const badge = document.createElement('span')
  badge.className = 'chapter-badge'
  badge.textContent = `✓ ${copy.chapterCleared}`
  header.append(title, badge)
  section.append(header)

  const entries = chapter.levels.map((level) => {
    const levelIndex = levelIds.indexOf(level.id)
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
    return { button, stars, level, levelIndex, chapterIndex }
  })
  if (entries.length > 0) {
    const list = document.createElement('div')
    list.className = 'level-list'
    list.append(...entries.map(({ button }) => button))
    section.append(list)
  }
  const note = document.createElement('p')
  note.className = 'chapter-note'
  section.append(note)
  return { chapter, section, badge, entries, note }
})
chapterList.replaceChildren(...chapterEntries.map(({ section }) => section))
const levelEntries = chapterEntries.flatMap(({ entries }) => entries)

const skinEntries = skins.map((skin) => {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'action skin-option'
  button.addEventListener('click', async () => {
    await save.setSkin(skin.id)
    renderLevels()
  })

  const cost = document.createElement('small')
  const required = String(skin.requiredStars)
  const lockedLabel = copy.skins.locked.replace('{n}', required)
  cost.textContent = copy.skins.cost.replace('{n}', required)
  button.append(spriteSpan(skin.glyph), cost)
  return { button, cost, lockedLabel, skin }
})
skinPicker.replaceChildren(...skinEntries.map(({ button }) => button))

function spriteSpan(id: string): HTMLSpanElement {
  const span = document.createElement('span')
  span.className = 'sprite'
  span.setAttribute('aria-hidden', 'true')
  paintSprite(span, id)
  return span
}

function mountLevel(level: Level) {
  const heading = levelHeading(chapters, level)
  levelTitle.textContent = heading.title
  ruleText.textContent = heading.rule
  bonus.textContent = level.bonus === undefined ? '' : bonusLine(level.bonus.caption)
  bonus.hidden = bonus.textContent === ''
  const skin = activeSkin(save.data).glyph
  const board = createBoard(
    playfield, level,
    (pos) => dispatch({ type: 'toggle', pos }),
    (impact) => feedback.play([impact]),
    skin,
  )

  const trayButtons = trayKinds(level).map((tile) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'action tray-tile'
    bindButton(button, () => dispatch({ type: 'select', tile }), (x, y) => {
      const pos = board.cellAt(x, y)
      if (pos !== undefined) dispatch({ type: 'place', tile, pos })
    })
    const label = tileLabel(tile)
    const name = document.createElement('span')
    name.className = 'tray-name'
    name.textContent = label
    const countLabel = document.createElement('span')
    button.append(spriteSpan(tileGlyph[tile]), name, countLabel)
    return { tile, label, button, countLabel }
  })

  tray.replaceChildren(...trayButtons.map(({ button }) => button))
  return { level, board, skin, trayButtons, handPlayed: false, newRule: heading.newRule }
}

function center(element: HTMLElement): string {
  const { left, top, width, height } = element.getBoundingClientRect()
  return `${left + width / 2}px ${top + height / 2}px`
}

function renderStars(element: HTMLElement, stars: StarResult['stars']): void {
  element.textContent = '★'.repeat(stars) + '☆'.repeat(MAX_STARS - stars)
  element.setAttribute('aria-label', copy.stars.replace('{n}', String(stars)))
}

function renderStarConditions(conditions: StarCondition[]): void {
  const rows = conditions.map(({ label, earned }) => {
    const row = document.createElement('li')
    row.dataset.earned = String(earned)
    const glyph = document.createElement('span')
    glyph.className = 'stars'
    glyph.setAttribute('aria-hidden', 'true')
    glyph.textContent = earned ? '★' : '☆'
    const name = document.createElement('span')
    name.textContent = label
    const status = document.createElement('span')
    status.className = 'visually-hidden'
    status.textContent = earned ? copy.starConditions.earned : copy.starConditions.missed
    row.append(glyph, name, status)
    return row
  })
  starConditionList.replaceChildren(...rows)
}

function renderLevels(): void {
  const current = progressIndex()
  const { stars: best } = save.data
  const total = totalStars(best)
  starTotal.textContent = starTotalLine(total, campaignStarMax)
  starTotal.setAttribute('aria-label', starTotalLabel(total, campaignStarMax))

  for (const [index, { chapter, section, badge, entries, note }] of chapterEntries.entries()) {
    const lockedBy = lockingChapter(chapters, index, best)
    const unlocked = lockedBy === undefined
    section.toggleAttribute('data-locked', !unlocked)
    badge.hidden = !isCleared(chapter, best)
    const noteText = entries.length === 0 ? copy.chapters[chapter.id].teaser ?? '' : ''
    note.textContent = unlocked ? noteText : lockLine(lockedBy + 1)
    note.hidden = note.textContent === ''
    for (const { button, stars, level, levelIndex } of entries) {
      button.disabled = !unlocked
      button.setAttribute('aria-current', String(levelIndex === current))
      renderStars(stars, best[level.id] ?? 0)
    }
  }

  const available = unlockedSkins(total)
  const active = activeSkin(save.data)
  for (const { button, cost, lockedLabel, skin } of skinEntries) {
    const locked = !available.includes(skin)
    button.disabled = locked
    button.setAttribute('aria-pressed', String(skin === active))
    button.setAttribute('aria-label', locked ? lockedLabel : copy.skins.names[skin.id])
    cost.hidden = !locked
  }
  const next = nextSkin(total)
  skinProgress.textContent = next === undefined ? '' : skinProgressLine(next.requiredStars - total, next.id)
  skinProgress.hidden = next === undefined
}

function clearedChapterIndex(): number | undefined {
  return newWinChapterIndex !== undefined && isCleared(chapters[newWinChapterIndex]!, save.data.stars)
    ? newWinChapterIndex
    : undefined
}

function renderTeaser(): void {
  const cleared = game.mode === 'complete' ? clearedChapterIndex() : undefined
  const next = cleared === undefined ? undefined : chapters[cleared + 1]
  teaser.textContent = next === undefined ? '' : copy.chapters[next.id].teaser ?? ''
  teaser.hidden = teaser.textContent === ''
}

function renderStarCount(): void {
  const total = String(totalStars(save.data.stars))
  starCount.textContent = copy.starCount.text.replace('{n}', total)
  starCount.setAttribute('aria-label', copy.starCount.label.replace('{n}', total))
}

function renderResultScore(): void {
  starsEarned.hidden = starConditionList.hidden = recordedWin === undefined
  if (recordedWin === undefined) {
    starsEarned.textContent = ''
    starsEarned.removeAttribute('aria-label')
    renderStarConditions([])
  } else {
    renderStars(starsEarned, recordedWin.score.stars)
    renderStarConditions(starConditions(view.level, recordedWin.score))
  }
  revealedNote.hidden = !recordedWin?.revealed
  revealedNote.textContent = recordedWin?.revealed ? copy.hints.revealed : ''
}

function renderApp(previous?: GameState): void {
  const { mode, speed, placements, cursor, selected, sim, auto, outcome, ran } = game
  levelsPanel.hidden = mode !== 'select'
  gamePanel.hidden = mode === 'select'
  newRuleTag.hidden = !view.newRule || ran
  renderStarCount()
  if (mode === 'select') renderLevels()

  const fails = failedRuns(save.data, view.level.id)
  const hint = hintProgress(save.data, view.level.id)
  const unlocked = mode === 'edit' && hintUnlocked(fails)
  const guidance = unlocked ? hintView(view.level, hint, placements) : undefined
  const text = guidance?.line ?? view.level.caption
  if (caption.textContent !== text) caption.textContent = text
  caption.classList.toggle('hint-line', guidance !== undefined)

  const speedLabel = copy.actions[`speed${speed}`]
  speedButton.textContent = speedLabel
  speedButton.setAttribute('aria-label', `Speed ${speedLabel}`)
  speedButton.setAttribute('aria-pressed', String(speed === 2))

  if (mode !== 'select' && (mode === 'edit' || sim !== previous?.sim)) {
    const snapshot = sim ?? createState(view.level, placements)
    const overlay = mode === 'edit' ? { cursor, placed: placements, hints: guidance?.cells ?? [] } : undefined
    view.board.paint(snapshot, preview(snapshot, 3), overlay)
    if (sim !== undefined) {
      feedback.play(sim.events.filter(({ type }) => type !== 'broke' && type !== 'finished'))
    }
  }
  for (const { tile, label, button, countLabel } of view.trayButtons) {
    const count = remaining(view.level, placements, tile)
    countLabel.textContent = `×${count}`
    button.disabled = mode !== 'edit' || count === 0
    button.setAttribute('aria-label', `${label}, ${count} remaining`)
    button.setAttribute('aria-pressed', String(!button.disabled && selected === tile))
  }

  const finished = outcome !== undefined
  tray.hidden = view.trayButtons.length === 0 || finished
  editLevelsButton.hidden = mode !== 'edit'
  runButton.textContent = auto ? copy.actions.stop : copy.actions.run
  runButton.hidden = finished
  hintButton.hidden = !unlocked
  const rung = unlocked ? nextHint(view.level, hint, placements, fails) : undefined
  hintButton.disabled = rung === undefined
  hintButton.textContent = rung?.kind === 'reveal' ? copy.actions.reveal : copy.actions.hint
  stepButton.hidden = finished
  stopButton.hidden = mode !== 'running' || auto
  resetButton.hidden = finished
  resetButton.disabled = resultResetButton.disabled = !canReset(game)
  result.hidden = !finished
  outcomeHeading.textContent = finished ? outcomeLine(sim, outcome) : ''
  const lines = finished ? resultLines(sim, outcome) : { explanation: '', damage: '' }
  explanation.textContent = lines.explanation
  damage.textContent = lines.damage
  damage.hidden = lines.damage === ''
  renderResultScore()
  renderTeaser()
  const inSameChapter = levelEntries[game.levelIndex + 1]?.chapterIndex === levelEntries[game.levelIndex]!.chapterIndex
  nextButton.hidden = !canGoNext(levels, game) || !inSameChapter
  nextButton.disabled = nextButton.hidden
  renderCue()
  if (mode === 'edit' && previous !== undefined && previous.mode !== 'edit') view.board.focus()
  // Measure after the controls and focus have positioned the board.
  if (mode !== 'select') view.board.refreshHint()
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
    paintSprite(ghostHand, tileGlyph[target.tile], '--tile-sprite')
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

function trackResult(write: Promise<void>): void {
  resultWrite = write
  void write.then(() => {
    renderStarCount()
    if (resultWrite === write) resultWrite = undefined
  })
}

function focusResult(): void {
  if (document.activeElement === speedButton) return
  const primary = nextButton.hidden ? (game.mode === 'complete' ? resultLevelsButton : editButton) : nextButton
  // Align the action to the bottom to leave room for the objective above it.
  primary.focus({ preventScroll: true })
  primary.scrollIntoView({ block: 'end' })
}

function dispatch(action: Action): void {
  const previous = game
  game = reduce(levels, game, action)
  if (game === previous) return
  try {
    if (previous.mode === 'complete' && game.mode === 'select') {
      portal.levelComplete(levels[previous.levelIndex]!.id)
    } else if (previous.mode === 'select' && game.mode === 'edit') {
      const cleared = clearedChapterIndex()
      if (cleared !== undefined && levelEntries[game.levelIndex]!.chapterIndex === cleared + 1) {
        portal.chapterComplete(chapters[cleared]!.id)
      }
    }
  } catch {
    // Keep navigation working if a portal adapter fails.
  }
  if (action.type === 'run' || action.type === 'step') feedback.unlock()

  if (previous.mode === 'complete' && game.mode !== 'complete') recordedWin = undefined
  if (game.mode === 'result' && previous.mode !== 'result') trackResult(save.recordFail(view.level.id))
  if (game.mode === 'complete' && previous.mode !== 'complete' && game.stars.stars !== 0) {
    const levelId = view.level.id
    const snapshot = game.sim
    const focus = document.activeElement
    // Record whether this solve is new before merging it with saved wins from other tabs.
    newWinChapterIndex = isSolved(save.data.stars, levelId) ? undefined : levelEntries[game.levelIndex]!.chapterIndex
    trackResult(save.recordStars(levelId, game.stars.stars).then((win) => {
      if (game.mode === 'select') renderLevels()
      if (game.mode === 'complete' && game.sim === snapshot) {
        const { solved, par, bonus } = game.stars
        const earnedExtras = win.stars > 1
        recordedWin = {
          score: { solved, par: earnedExtras && par, bonus: earnedExtras && bonus, stars: win.stars },
          revealed: win.revealed,
        }
        renderResultScore()
        renderTeaser()
        if (document.activeElement === focus || document.activeElement === document.body) focusResult()
      }
    }))
  } else if (game.mode === 'edit') {
    newWinChapterIndex = undefined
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
    view = mountLevel(levels[game.levelIndex]!)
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
    if (game.mode === 'result') focusResult()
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
bindButton(hintButton, async () => {
  const { level } = view
  const { placements } = game
  const showSolution = hintButton.textContent === copy.actions.reveal
  await save.recordHint(level.id, (hint, fails) => {
    const rung = nextHint(level, hint, placements, fails)
    return (rung?.kind === 'reveal') === showSolution ? takeHint(hint, rung) : hint
  })
  if (game.mode === 'edit') renderApp(game)
})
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
  const { level, skin } = view
  shareButton.setAttribute('aria-disabled', 'true')

  let label = copy.actions.share
  try {
    let share = preparedShare
    if (share === undefined) {
      shareButton.textContent = copy.actions.sharePreparing
      const { prepareReplay } = await import('../share/replay')
      share = await prepareReplay(level, placements, skin)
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
resetButton.textContent = resultResetButton.textContent = copy.actions.reset
resetButton.addEventListener('click', () => {
  dispatch({ type: 'reset' })
  view.board.focus()
})
for (const [button, type] of [[editButton, 'edit'], [resultResetButton, 'reset']] as const) {
  button.addEventListener('click', async () => {
    const snapshot = game.sim
    if (resultWrite !== undefined) await resultWrite
    if (game.sim === snapshot) dispatch({ type })
  })
}
nextButton.addEventListener('click', () => dispatch({ type: 'next' }))
ghostHand.addEventListener('animationend', () => {
  view.handPlayed = true
  renderCue()
})
window.addEventListener('resize', renderCue)
window.addEventListener('scroll', renderCue, { passive: true })
renderMute()
renderApp()
