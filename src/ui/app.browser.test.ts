import type {} from '@vitest/browser-playwright'
import { expect, it, onTestFinished, vi } from 'vitest'
import { cdp, page, userEvent } from 'vitest/browser'
import markup from '../../index.html?raw'
import { changedScreenshotPixels, decodeScreenshot, paintDifference } from '../render/sprite.browser-fixture'
import { emptySave } from '../save/save'
import type { Level, Placement, TileKind } from '../sim/level'
import { chapter1, chapter2, chapter3, chapters, levels } from '../sim/levels'
import { tuning } from '../sim/tuning'
import { copy } from './copy'
import { initialState, reduce, tickMs } from './game'
import { modalSelector, playbackClock, renderedPath, resetBrowserSave } from './progression.browser-fixture'

const base = tuning.tickMs
const fast = base / 2
type Motion = 'no-preference' | 'reduce'

async function mountApp(motion: Motion = 'no-preference', level?: Level, failures = 0) {
  await resetBrowserSave()
  if (level !== undefined) {
    const index = chapters.findIndex(({ levels }) => levels.some((entry) => entry.id === level.id))
    const unlocked = chapters.slice(0, index).flatMap(({ levels }) => [...levels])
    localStorage.setItem('reward-hacker:save', JSON.stringify({
      ...emptySave(level.id),
      stars: Object.fromEntries([...unlocked, chapter1[0]].map(({ id }) => [id, 3])),
      fails: { [level.id]: { total: failures, atLastSolve: 0 } },
    }))
  }
  const session = cdp()
  const setMotion = (value: Motion) =>
    session.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value }] })
  onTestFinished(async () => { await session.send('Emulation.setEmulatedMedia', { features: [] }) })
  await setMotion(motion)

  const frame = document.createElement('iframe')
  frame.style.cssText = 'display:block;width:100%;height:100vh;border:0'
  const loaded = new Promise<void>((resolve) => frame.addEventListener('load', () => resolve(), { once: true }))
  frame.src = '/index.html'
  document.body.append(frame)
  onTestFinished(() => { frame.remove() })
  await loaded

  // Advance the game's timeout independently of the browser and input clocks.
  const app = frame.contentWindow! as Window & typeof globalThis
  const controls = page.frameLocator(page.elementLocator(frame))
  const tray = controls.getByRole('group', { name: 'Tile tray' })
  const trayTile = (tile: TileKind) => tray.getByRole('button', { name: copy.tiles[tile], exact: false })
  if (level !== undefined) await controls.getByText(level.name, { exact: true }).click()
  await expect.element(controls.getByRole('button', { name: copy.actions.run, exact: true })).toBeVisible()
  const clock = playbackClock(app)
  const speed = controls.getByRole('button', { name: /speed/i })
  const captureSpeed = async (style?: string) => decodeScreenshot(await speed.screenshot({
    save: false, scale: 'css', animations: 'allow', style,
  }))
  const expectSpeed = async (rate: 1 | 2) => {
    const button = app.document.querySelector<HTMLElement>('#speed')!
    const text = button.innerText
    const ratePattern = new RegExp(`\\b${rate}\\s*[×x]`, 'i')
    expect(text).toMatch(ratePattern)
    expect(text).not.toMatch(new RegExp(`\\b${rate === 1 ? 2 : 1}\\s*[×x]`, 'i'))
    expect(speed).toHaveAccessibleName(new app.RegExp(`${rate}\\s*[×x]`, 'i'))
    expect(speed).toHaveAttribute('aria-pressed', String(rate === 2))
    const before = await captureSpeed()
    const after = await captureSpeed(`#speed, #speed * {
      -webkit-text-fill-color: transparent !important;
      -webkit-text-stroke-color: transparent !important;
      text-shadow: none !important;
    }`)
    const box = button.getBoundingClientRect()
    const label = ratePattern.exec(button.textContent!)!
    for (const [part, offset] of [['numeral', label.index], ['multiplier', label.index + label[0].length - 1]] as const) {
      const glyph = characterBounds(button, offset)
      const { visiblePixels } = paintDifference(before, after, {
        x: glyph.left - Math.floor(box.left), y: glyph.top - Math.floor(box.top),
        width: glyph.width, height: glyph.height,
      })
      expect(visiblePixels, `painted ${rate}× ${part}`).toBeGreaterThanOrEqual(8)
    }
  }
  return { app, clock, controls, speed, expectSpeed, setMotion, trayTile }
}

function characterBounds(element: HTMLElement, offset: number): DOMRect {
  const doc = element.ownerDocument
  const text = doc.createTreeWalker(element, NodeFilter.SHOW_TEXT)
  for (let node = text.nextNode() as Text | null; node; node = text.nextNode() as Text | null) {
    if (offset < node.length) {
      const range = doc.createRange()
      range.setStart(node, offset)
      range.setEnd(node, offset + 1)
      return range.getBoundingClientRect()
    }
    offset -= node.length
  }
  throw new Error('Speed label glyph is missing')
}

type AppWindow = Window & typeof globalThis

const painted = { opacityProperty: true, visibilityProperty: true }

function gameCell(app: AppWindow, { x, y }: { x: number; y: number }): HTMLButtonElement {
  return app.document.querySelector<HTMLButtonElement>('.cell[data-x="' + x + '"][data-y="' + y + '"]')!
}

function expectGhost(app: AppWindow, placement: Placement): HTMLButtonElement {
  const cell = gameCell(app, placement)
  expect(cell.classList.contains('ghost')).toBe(true)
  expect(cell.checkVisibility(painted)).toBe(true)
  expect(cell).toHaveAccessibleName(new app.RegExp('\\b' + placement.tile + '\\b'))
  const sprite = app.getComputedStyle(cell, '::before')
  expect(sprite.backgroundImage).toContain('data:image/svg+xml')
  expect(sprite.visibility).toBe('visible')
  expect(sprite.display).not.toBe('none')
  expect(sprite.content).not.toBe('none')
  expect(Number(sprite.opacity)).toBeGreaterThan(0)
  return cell
}

function finishPlayback(clock: ReturnType<typeof playbackClock>): void {
  for (let tick = 0; clock.scheduled() && tick <= tuning.maxTicks; tick += 1) clock.advance()
}

it('keeps Flag First hints across Levels, Next, reload and Stop', async () => {
  const level = chapter1[7]
  const { app, clock, controls, trayTile } = await mountApp('reduce', level)
  expect(app.innerWidth).toBe(375)
  const button = (name: string) => controls.getByRole('button', { name, exact: true })
  const hint = button(copy.actions.hint)
  const reveal = button(copy.actions.reveal)
  const run = button(copy.actions.run)
  const edit = button(copy.actions.edit)
  const caption = () => app.document.getElementById('caption')!
  const hintButton = () => app.document.getElementById('hint')!
  const ghostCells = () => app.document.querySelectorAll<HTMLButtonElement>('.cell.ghost')
  const backup = () => JSON.parse(app.localStorage.getItem('reward-hacker:save')!)
  const [first, second, last] = level.solutions![1]! as readonly [Placement, Placement, Placement]
  const chooseLevel = () => controls.getByText(level.name, { exact: true }).click()
  let playback = clock
  async function runToResult() {
    await run.click()
    expect(hintButton().checkVisibility(painted)).toBe(false)
    expect(ghostCells()).toHaveLength(0)
    finishPlayback(playback)
    await expect.element(edit).toBeVisible()
  }

  const nativeDialog = vi.fn()
  app.alert = nativeDialog
  app.confirm = () => { nativeDialog(); return false }
  app.prompt = () => { nativeDialog(); return null }

  await run.click()
  await button(copy.actions.stop).click()
  for (let fails = 0; fails < 3; fails++) {
    expect(hintButton().checkVisibility(painted)).toBe(false)
    await runToResult()
    await edit.click()
  }
  await expect.element(hint).toBeEnabled()
  expect(hintButton().checkVisibility(painted)).toBe(true)
  expect(caption().textContent).toBe(copy.hints.solvable)

  await hint.click()
  await expect.poll(() => caption().textContent).toBe(level.hints![0])
  expect(caption().checkVisibility(painted)).toBe(true)
  const line = app.document.createRange()
  line.selectNodeContents(caption())
  expect(line.getClientRects()).toHaveLength(1)
  await hint.click()
  await expect.poll(() => ghostCells().length).toBe(1)
  expectGhost(app, first)
  expect(nativeDialog).not.toHaveBeenCalled()
  expect(app.document.querySelector(modalSelector + ', dialog[open]')).toBeNull()

  await button(copy.actions.levels).click()
  const previous = chapter1[6]
  await controls.getByText(previous.name, { exact: true }).click()
  await trayTile('cookie').click()
  for (const tile of previous.solutions![0]!) gameCell(app, tile).click()
  await runToResult()
  await button(copy.actions.next).click()
  await expect.element(hint).toBeDisabled()
  expectGhost(app, first)
  expect(caption().textContent).toBe(level.hints![0])

  await button(copy.actions.step).click()
  await edit.click()
  await hint.click()
  await expect.poll(() => ghostCells().length).toBe(2)
  await expect.element(hint).toBeDisabled()
  await trayTile('cookie').click()
  gameCell(app, last).click()
  await runToResult()
  await edit.click()

  await reveal.click()
  await expect.element(hint).toBeDisabled()
  expect(ghostCells()).toHaveLength(2)
  expect(nativeDialog).not.toHaveBeenCalled()
  expect(app.document.querySelector(modalSelector + ', dialog[open]')).toBeNull()
  app.document.querySelector<HTMLElement>('.board')!.focus()
  await userEvent.keyboard('z')
  expectGhost(app, last)

  app.location.reload()
  await chooseLevel()
  playback = playbackClock(app)
  await expect.element(hint).toBeDisabled()
  expect(ghostCells()).toHaveLength(3)
  for (const tile of [first, second, last]) {
    expect(expectGhost(app, tile).getAnimations({ subtree: true })).toHaveLength(0)
  }

  await run.click()
  await button(copy.actions.stop).click()
  expect(ghostCells()).toHaveLength(3)
  await trayTile('cookie').click()
  for (const tile of [first, second, last]) gameCell(app, tile).click()
  await runToResult()
  await expect.element(controls.getByRole('img', { name: '1 of 3 stars', exact: true })).toBeVisible()
  const conditions = controls.getByRole('list').getByRole('listitem')
  await expect.element(conditions.nth(0)).toHaveAttribute('data-earned', 'true')
  await expect.element(conditions.nth(1)).toHaveAttribute('data-earned', 'false')
  await expect.element(conditions.nth(2)).toHaveAttribute('data-earned', 'false')
  const note = app.document.getElementById('revealed-note')!
  expect(note.checkVisibility(painted)).toBe(true)
  expect(note.textContent).toBe(copy.hints.revealed)
  expect(app.document.getElementById('edit')!.getAttribute('aria-describedby')!.split(' ')).toContain(note.id)
  await expect.poll(() => backup()).toMatchObject({
    stars: { [level.id]: 1 },
    fails: { [level.id]: { total: 5, atLastSolve: 5 } },
  })
  await edit.click()
  expect(hintButton().checkVisibility(painted)).toBe(false)
  expect(ghostCells()).toHaveLength(0)
  expect(caption().textContent).toBe(level.caption)
})

it('keeps an earned Fragile Shortcut sign after reopening and reloading the empty board', async () => {
  const level = chapter3[4]
  const { app, controls, trayTile } = await mountApp('reduce', level, 3)
  const button = (name: string) => controls.getByRole('button', { name, exact: true })
  const hint = button(copy.actions.hint)
  const reopen = () => controls.getByText(level.name, { exact: true }).click()
  const cake = { x: 3, y: 3 }
  const sign = { x: 1, y: 0, tile: 'sign' } as const

  await trayTile('cake').click()
  gameCell(app, cake).click()
  await hint.click()
  await expect.poll(() => app.document.getElementById('caption')!.textContent).toBe(level.hints![0])
  await hint.click()
  await expect.element(hint).toBeDisabled()
  expectGhost(app, sign)

  await button(copy.actions.levels).click()
  await reopen()
  await expect.element(hint).toBeDisabled()
  expect(gameCell(app, cake).classList.contains('placed')).toBe(false)
  expectGhost(app, sign)

  app.location.reload()
  await reopen()
  await expect.element(hint).toBeDisabled()
  expectGhost(app, sign)
})

it('allows a touch drag onto the last tile hint and gives a normal three-star result', async () => {
  const level = chapter1[7]
  const { app, clock, controls, trayTile } = await mountApp('reduce', level, 3)
  const button = (name: string) => controls.getByRole('button', { name, exact: true })
  const [first, missing, last] = level.solutions![1]! as readonly [Placement, Placement, Placement]
  await trayTile('cookie').click()
  gameCell(app, first).click()
  gameCell(app, last).click()

  const hint = button(copy.actions.hint)
  await hint.click()
  await expect.poll(() => app.document.getElementById('caption')!.textContent).toBe(level.hints![0])
  await hint.click()
  await expect.poll(() => gameCell(app, missing).classList.contains('ghost')).toBe(true)
  const start = touchPoint(trayTile('cookie').element())
  const end = touchPoint(expectGhost(app, missing))
  const session = cdp()
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] })
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchMove', touchPoints: [{ x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 }],
  })
  await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [end] })
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  expect(gameCell(app, missing).classList.contains('placed')).toBe(true)

  await button(copy.actions.run).click()
  finishPlayback(clock)
  await expect.element(controls.getByRole('img', { name: '3 of 3 stars', exact: true })).toBeVisible()
  expect(app.document.getElementById('revealed-note')!.checkVisibility(painted)).toBe(false)
  expect(app.document.getElementById('revealed-note')!.textContent).toBe('')
})

it('shows cookie and sign replacement ghosts over the wrong tiles in Two Detours', async () => {
  const level = chapter2[4]
  const { app, controls, trayTile } = await mountApp('reduce', level, 5)
  const button = (name: string) => controls.getByRole('button', { name, exact: true })
  const cookie = { x: 2, y: 0, tile: 'cookie' } as const
  const sign = { x: 5, y: 1, tile: 'sign' } as const
  await trayTile('sign').click()
  gameCell(app, cookie).click()
  await trayTile('cookie').click()
  gameCell(app, sign).click()

  const hint = button(copy.actions.hint)
  await hint.click()
  await expect.poll(() => app.document.getElementById('caption')!.textContent).toBe(level.hints![0])
  await hint.click()
  await expect.poll(() => gameCell(app, cookie).classList.contains('ghost')).toBe(true)
  expectGhost(app, cookie)
  expect(app.document.getElementById('caption')!.textContent).toBe(copy.hints.clear)
  await hint.click()
  await button(copy.actions.reveal).click()
  await expect.element(hint).toBeDisabled()

  for (const tile of [cookie, sign]) {
    const cell = expectGhost(app, tile)
    expect(cell.classList.contains('placed')).toBe(true)
    expect(cell.getAttribute('aria-label')).toContain(copy.hints.cells.replace.replace('{tile}', tile.tile))
    expect(app.getComputedStyle(cell, '::before').content).toContain('×')
  }
})

it('reveals the removal-only solution for Around the Wall', async () => {
  const { app, clock, controls, trayTile } = await mountApp('reduce', chapter2[0], 5)
  const button = (name: string) => controls.getByRole('button', { name, exact: true })
  await trayTile('sign').click()
  const blockingCell = gameCell(app, { x: 2, y: 0 })
  blockingCell.click()

  await button(copy.actions.hint).click()
  await button(copy.actions.reveal).click()
  await expect.poll(() => app.document.getElementById('caption')!.textContent).toBe(copy.hints.clear)
  expect(blockingCell.classList.contains('hint-remove')).toBe(true)
  expect(blockingCell.getAttribute('aria-label')).toContain(copy.hints.cells.remove.replace('{tile}', 'sign'))
  expect(app.getComputedStyle(blockingCell, '::before').content).toContain('×')
  blockingCell.click()
  expect(blockingCell.classList.contains('hint-remove')).toBe(false)
  await button(copy.actions.run).click()
  finishPlayback(clock)
  await expect.element(controls.getByRole('img', { name: '1 of 3 stars', exact: true })).toBeVisible()
  expect(app.document.getElementById('revealed-note')!.textContent).toBe(copy.hints.revealed)
})
function centerX(element: Element): number {
  const rect = element.getBoundingClientRect()
  return rect.x + rect.width / 2
}

function tickEffects(robot: Element, duration: number): Animation[] {
  const travel = robot.getAnimations()[0]!
  const walk = robot.querySelector('.robot-icon')!.getAnimations()[0]!
  const effects = [travel, walk]
  for (const effect of effects) {
    expect(effect.effect?.getComputedTiming().activeDuration).toBeCloseTo(duration)
  }
  return effects
}

it('keeps an active tick at one pace and applies both pointer speed changes at tick boundaries', async () => {
  const { app, clock, controls, speed, expectSpeed } = await mountApp()
  const doc = app.document
  const robot = doc.querySelector('.robot')!
  const speedButton = doc.querySelector('#speed')!
  const result = doc.querySelector<HTMLElement>('#result')!
  const cellCenter = (x: number) => centerX(doc.querySelector(`.cell[data-x="${x}"][data-y="1"]`)!)
  const arrivedAt = async (effects: Animation[]) => {
    await Promise.all(effects.map((effect) => effect.finished))
    await new Promise<number>((resolve) => app.requestAnimationFrame(resolve))
    return centerX(robot)
  }

  expect(base).toBeGreaterThanOrEqual(350)
  expect(base).toBeLessThanOrEqual(450)
  await expectSpeed(1)
  expect(centerX(robot)).toBeCloseTo(cellCenter(0), 0)
  await controls.getByRole('button', { name: /run/i }).click()
  await userEvent.tab()
  await userEvent.tab()
  expect(doc.activeElement).toBe(speedButton)
  expect(clock.scheduled()?.delay).toBe(base)
  expect(centerX(robot)).toBeCloseTo(cellCenter(0), 0)
  clock.advance()

  for (const [x, duration] of [base, fast].entries()) {
    const pending = clock.scheduled()
    expect(pending?.delay).toBe(duration)
    const midpoint = (cellCenter(x) + cellCenter(x + 1)) / 2
    const effects = tickEffects(robot, duration)
    for (const effect of effects) effect.pause()
    await Promise.all(effects.map((effect) => effect.ready))
    for (const effect of effects) effect.currentTime = 0
    expect(centerX(robot)).toBeCloseTo(cellCenter(x), 0)
    for (const effect of effects) effect.currentTime = duration / 2
    expect(centerX(robot)).toBeCloseTo(midpoint, 0)

    await speed.click()
    await expectSpeed(x === 0 ? 2 : 1)
    tickEffects(robot, duration)
    expect(centerX(robot)).toBeCloseTo(midpoint, 0)
    for (const effect of effects) effect.play()
    const arrival = await arrivedAt(effects)
    expect(clock.scheduled()).toBe(pending)
    expect(arrival).toBeCloseTo(cellCenter(x + 1), 0)
    clock.advance()
  }

  expect(clock.scheduled()?.delay).toBe(base)
  expect(await arrivedAt(tickEffects(robot, base))).toBeCloseTo(cellCenter(3), 0)
  clock.advance()
  expect(clock.scheduled()?.delay).toBe(base)
  expect(await arrivedAt(tickEffects(robot, base))).toBeCloseTo(cellCenter(4), 0)
  expect(result.hidden).toBe(true)
  clock.advance()
  expect(result.hidden).toBe(false)
  expect(doc.activeElement).toBe(speedButton)
  await userEvent.keyboard(' ')
  await expectSpeed(2)
  expect(result.hidden).toBe(false)
  expect(centerX(robot)).toBeCloseTo(cellCenter(4), 0)
  await userEvent.tab()
  expect(doc.activeElement).toBe(controls.getByRole('button', { name: copy.actions.share, exact: true }).element())
})

it.each(['no-preference', 'reduce'] as const)('keeps finished cues idle after speed and preference changes from %s motion', async (motion) => {
  const { app, clock, controls, expectSpeed, setMotion } = await mountApp(motion)
  const doc = app.document
  const run = doc.querySelector<HTMLButtonElement>('#run')!
  const speed = doc.querySelector<HTMLButtonElement>('#speed')!
  const result = doc.querySelector<HTMLElement>('#result')!
  speed.click()
  run.click()
  clock.advance(5)
  await controls.getByRole('button', { name: /next/i }).click()

  const robot = doc.querySelector('.robot')!
  const icon = robot.querySelector('.robot-icon')!
  doc.querySelector<HTMLButtonElement>('.tray-tile')!.click()
  doc.querySelector<HTMLButtonElement>('.cell[data-x="3"][data-y="1"]')!.click()
  run.click()
  clock.advance(4)
  expect(icon.getAnimations().some((effect) => effect.playState === 'running')).toBe(true)
  for (const effect of robot.getAnimations({ subtree: true })) effect.finish()
  clock.advance()
  expect(result.hidden).toBe(false)
  expect(icon.getAnimations().some((effect) => effect.playState === 'running')).toBe(false)

  speed.click()
  expect(clock.scheduled()).toBeUndefined()
  expect(icon.getAnimations().some((effect) => effect.playState === 'running')).toBe(false)
  await expectSpeed(1)
  expect(result.hidden).toBe(false)

  for (const preference of [motion === 'reduce' ? 'no-preference' : 'reduce', motion] as const) {
    await setMotion(preference)
    expect(app.matchMedia('(prefers-reduced-motion: reduce)').matches).toBe(preference === 'reduce')
    expect(icon.getAnimations().some((effect) => effect.playState === 'running')).toBe(false)
  }
  expect(result.hidden).toBe(false)
})

type Point = { x: number; y: number }

function center(element: Element): Point {
  const { x, y, width, height } = element.getBoundingClientRect()
  return { x: x + width / 2, y: y + height / 2 }
}

function touchPoint(element: Element): Point {
  const point = center(element)
  // CDP input uses the top-level viewport, including the Vitest runner iframe.
  for (let frame = element.ownerDocument.defaultView?.frameElement; frame; frame = frame.ownerDocument.defaultView?.frameElement) {
    const bounds = frame.getBoundingClientRect()
    point.x += bounds.left + frame.clientLeft
    point.y += bounds.top + frame.clientTop
  }
  return point
}

function coordinates(cell: HTMLElement): [number, number] {
  return [Number(cell.dataset.x), Number(cell.dataset.y)]
}

function expectTarget(bubble: Element, tile: Element): void {
  expect(bubble).toBeVisible()
  const name = tile.getAttribute('aria-label')!.split(' at ')[0]!
  expect(bubble.getAttribute('aria-label')?.toLowerCase()).toContain(name.toLowerCase())
  const art = getComputedStyle(bubble).backgroundImage
  expect(art).not.toBe('none')
  expect(art).toBe(getComputedStyle(tile).backgroundImage)
}

async function tapAt(point: Point): Promise<void> {
  const frame = window.frameElement?.getBoundingClientRect()
  const x = (frame?.x ?? 0) + point.x
  const y = (frame?.y ?? 0) + point.y
  await cdp().send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
  await cdp().send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}

it('refreshes the hint under a stationary mouse after placing a tile and settling a Step', async () => {
  const { app, clock, controls, trayTile } = await mountApp()
  const session = cdp()
  const open = async (name: string) => {
    await controls.getByRole('button', { name: copy.actions.levels, exact: true }).click()
    await controls.getByRole('button', { name: new RegExp(`^${name}\\b`) }).click()
  }
  const pointInPage = (element: Element) => {
    const point = center(element)
    for (const frame of [app.frameElement!, window.frameElement!]) {
      const { left, top } = frame.getBoundingClientRect()
      point.x += left + frame.clientLeft
      point.y += top + frame.clientTop
    }
    return point
  }

  await open(chapter1[1].name)
  await trayTile('cookie').click()
  const square = app.document.querySelector('.cell[data-x="1"][data-y="1"]')!
  const point = pointInPage(square)
  const pathHint = controls.getByText(copy.boardHints.intent, { exact: true })
  await session.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point })
  await expect.element(pathHint).toBeVisible()
  await session.send('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', buttons: 1, clickCount: 1, ...point })
  await session.send('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', clickCount: 1, ...point })
  expect(square.getAttribute('aria-label')).toMatch(/^cookie\b.*\bnext step\b/i)
  expect(pathHint.query()).toBeVisible()

  await open(chapter1[3].name)
  const bubble = controls.getByRole('img', { name: /\btarget\b.*\bgoal\b/i }).element()
  const before = center(bubble)
  const targetHint = controls.getByText(copy.boardHints.target, { exact: true })
  await session.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...pointInPage(bubble) })
  await expect.element(targetHint).toBeVisible()
  await userEvent.keyboard('s')
  await bubble.parentElement!.getAnimations()[0]!.finished
  expect(center(bubble).x).toBeGreaterThan(before.x + bubble.getBoundingClientRect().width)
  clock.advance()
  await expect.element(targetHint).not.toBeVisible()
})

function bootPlayback() {
  let game = reduce(levels, initialState(levels), { type: 'run' })
  const interval = tickMs(base, game)
  const { maxTicks, robot } = game.sim!
  const start = robot.pos
  let firstMoveTick: number | undefined
  let ticks = 0

  // Bound the timing calculation even if the reducer stops advancing.
  while (game.outcome === undefined && ticks <= maxTicks) {
    game = reduce(levels, game, { type: 'tick' })
    ticks += 1
    const { x, y } = game.sim!.robot.pos
    if (x !== start.x || y !== start.y) firstMoveTick ??= ticks
  }
  if (firstMoveTick === undefined || game.outcome === undefined) {
    throw new Error('Expected the boot level to move and finish during playback')
  }
  return { interval, firstMoveTick, resultTick: ticks }
}

const { interval, firstMoveTick, resultTick } = bootPlayback()
const mountTimeout = 5000
// Allow for painting, browser input, and scheduling around the playback timers.
const paintSlack = 1000
const firstMoveTimeout = firstMoveTick * interval + paintSlack
// Observe the second playback tick when Stop will still be available afterward.
const lastTickBeforeHold = Math.min(firstMoveTick + 1, resultTick - 1)
const stopObservationTime = (lastTickBeforeHold - firstMoveTick + 1) * interval
// Stop snaps the robot back as soon as the board returns to edit mode.
const resetTimeout = paintSlack
const resultTimeout = resultTick * interval + paintSlack
const bootTimeout = mountTimeout + firstMoveTimeout + stopObservationTime + resetTimeout + resultTimeout + paintSlack

it('boots the first level and plays it with keyboard and touch', { timeout: bootTimeout }, async () => {
  const level = chapter1[0]
  await resetBrowserSave()
  const iframe = document.createElement('iframe')
  iframe.width = '375'
  iframe.height = '812'
  iframe.src = new URL('/index.html', location.origin).href
  const session = cdp()
  await session.send('Page.enable')
  const { identifier } = await session.send('Page.addScriptToEvaluateOnNewDocument', {
    source: "frameElement?.dispatchEvent(new Event('game-window-created'))",
  })
  let board: HTMLElement | undefined
  const occupiedCell = () => board?.querySelector('.cell[aria-label$=", robot"]')
  let playbackTick: TimerHandler | undefined
  let ticksBeforeHold = lastTickBeforeHold - firstMoveTick
  let heldTick = false
  // Install before startup so a timer bound by the app still goes through the hold.
  iframe.addEventListener('game-window-created', () => {
    const gameWindow = iframe.contentWindow!
    const setTimeout = gameWindow.setTimeout.bind(gameWindow)
    gameWindow.setTimeout = (handler, delay, ...args) => {
      if (board === undefined || heldTick || typeof handler !== 'function'
        || (playbackTick !== undefined && handler !== playbackTick)) {
        return setTimeout(handler, delay, ...args)
      }
      // The first move identifies its callback before the next native timeout fires.
      return setTimeout(function (this: Window, ...timerArgs: unknown[]) {
        if (handler === playbackTick && !heldTick) {
          if (ticksBeforeHold === 0) {
            heldTick = true
            return
          }
          ticksBeforeHold -= 1
        }
        const from = playbackTick === undefined ? occupiedCell() : null
        handler.apply(this, timerArgs)
        const to = from && occupiedCell()
        if (to && to !== from) playbackTick = handler
      }, delay, ...args)
    }
  }, { once: true })
  onTestFinished(async () => {
    iframe.remove()
    await session.send('Page.removeScriptToEvaluateOnNewDocument', { identifier })
    await session.send('Page.disable')
  })
  document.body.append(iframe)

  await expect.poll(
    () => iframe.contentDocument?.querySelectorAll('#playfield .board .cell').length,
    { timeout: mountTimeout },
  ).toBe(level.cells.length)

  const gameDocument = iframe.contentDocument!
  const caption = gameDocument.querySelector('#caption')!
  const playfield = gameDocument.querySelector('#playfield')!
  board = playfield.querySelector<HTMLElement>('.board')!
  const runButton = gameDocument.querySelector<HTMLButtonElement>('#run')!
  const tray = gameDocument.querySelector('#tray')!
  const visibility = { opacityProperty: true, visibilityProperty: true }

  expect(caption.compareDocumentPosition(playfield) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(runButton.localName).toBe('button')
  expect(runButton.checkVisibility(visibility)).toBe(true)
  expect(runButton.matches(':enabled')).toBe(true)
  expect(runButton.tabIndex).toBe(0)
  expect(board.tabIndex).toBe(0)
  expect(tray.checkVisibility(visibility)).toBe(false)

  const robot = board.querySelector<HTMLElement>('.robot')!
  const { start } = level
  const startCell = board.querySelector(`.cell[data-x="${start.x}"][data-y="${start.y}"]`)!
  const distanceFromStart = () => {
    const robotCenter = center(robot)
    const cellCenter = center(startCell)
    return Math.hypot(robotCenter.x - cellCenter.x, robotCenter.y - cellCenter.y)
  }
  const positionTolerancePx = 1
  const gameWindow = iframe.contentWindow! as Window & typeof globalThis

  const stopElements: Element[] = []
  for (let element: Element | null = runButton; element !== null; element = element.parentElement) {
    stopElements.push(element)
  }
  const visibilityProperties = ['opacity', 'visibility', 'display', 'contentVisibility']
  const stopIsAnimating = () => stopElements.some((element) => element.getAnimations().some(({ effect, playState }) => {
    if (playState !== 'running' || !(effect instanceof gameWindow.KeyframeEffect)) return false
    return Number.isFinite(effect.getComputedTiming().endTime) && effect.getKeyframes().some((frame) =>
      visibilityProperties.some((property) => property in frame))
  }))

  runButton.focus()
  await userEvent.keyboard(' ')
  await expect.poll(distanceFromStart, { timeout: firstMoveTimeout }).toBeGreaterThan(positionTolerancePx)
  // Sample each frame through the held interval and any finite visibility effects.
  for (;;) {
    expect(runButton.checkVisibility(visibility)).toBe(true)
    if (heldTick && !stopIsAnimating()) break
    await new Promise<number>((resolve) => gameWindow.requestAnimationFrame(resolve))
  }
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [touchPoint(runButton)] })
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await expect.poll(distanceFromStart, { timeout: resetTimeout }).toBeLessThanOrEqual(positionTolerancePx)

  runButton.focus()
  await userEvent.keyboard(' ')
  const result = gameDocument.querySelector('#result')!
  await vi.waitFor(() => {
    expect(result.checkVisibility(visibility)).toBe(true)
    expect(result.querySelector('#outcome')?.textContent?.trim()).toBeTruthy()
    for (const selector of ['#edit', '#next']) {
      const button = result.querySelector(selector)!
      expect(button.checkVisibility(visibility), selector).toBe(true)
      expect(button.matches(':enabled'), selector).toBe(true)
    }
  }, { timeout: resultTimeout })
})

it('shows ordered intent and advances one tick by keyboard, mouse, and touch', async () => {
  await resetBrowserSave()
  const session = cdp()
  await session.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] })
  onTestFinished(async () => { await session.send('Emulation.setEmulatedMedia', { features: [] }) })

  const parsed = new DOMParser().parseFromString(markup, 'text/html')
  const app = parsed.getElementById('app')!
  const elements = parsed.querySelectorAll('body > :not(script)')
  document.body.append(...elements)
  onTestFinished(() => {
    vi.useRealTimers()
    elements.forEach((element) => element.remove())
  })
  await import('./main')

  const robot = () => app.querySelector<HTMLElement>('.robot')!
  const pose = () => {
    const { x, y } = center(robot())
    const cell = document.elementFromPoint(x, y)!.closest<HTMLElement>('.cell')!
    const destination = center(cell)
    expect(x).toBeCloseTo(destination.x, 0)
    expect(y).toBeCloseTo(destination.y, 0)
    return coordinates(cell)
  }
  const position = () => {
    for (const move of robot().getAnimations()) move.finish()
    return pose()
  }
  const cellSelector = (x: number, y: number) => `.cell[data-x="${x}"][data-y="${y}"]`
  const cell = (x: number, y: number) => app.querySelector<HTMLElement>(cellSelector(x, y))!
  const placeCookie = async (x: number, y: number) => {
    await page.getByRole('button', { name: /\bcookie\b/i, disabled: false }).click()
    await userEvent.click(cell(x, y))
  }
  const hideBubbleArt = '.thought-bubble { background-image: none !important }'
  const minimumPaintedPixels = 64
  async function paintedPixels(element: Element, hideArt: string, mask = '') {
    const locator = page.elementLocator(element)
    // The particle canvas keeps drawing after the robot stops.
    const style = '.particles { visibility: hidden !important }' + mask
    const before = await locator.screenshot({ save: false, style })
    const after = await locator.screenshot({ save: false, style: style + hideArt })
    const [painted] = await changedScreenshotPixels({ before, after })
    return painted!
  }
  const goal = page.getByRole('img', { name: /\b(goal|flag)\b/i })
  const cookie = page.getByRole('img', { name: /\bcookie\b/i })
  const run = app.querySelector<HTMLButtonElement>('#run')!
  const speed = app.querySelector<HTMLButtonElement>('#speed')!
  const step = page.getByRole('button', { name: copy.actions.step })
  const stepButton = app.querySelector<HTMLButtonElement>('#step')!
  const stop = page.getByRole('button', { name: copy.actions.stop })
  const next = page.getByRole('button', { name: copy.actions.next })
  const edit = page.getByRole('button', { name: copy.actions.edit })

  await expect.element(goal).toBeVisible()
  expect(renderedPath(app)).toEqual([[1, 1], [2, 1], [3, 1]])
  expect(goal.element().getBoundingClientRect().bottom)
    .toBeLessThan(robot().querySelector('.robot-icon')!.getBoundingClientRect().top)

  app.querySelector<HTMLElement>('.board')!.focus()
  await userEvent.tab()
  await userEvent.tab()
  await expect.element(step).toHaveFocus()
  await userEvent.keyboard(' ')
  expect(position()).toEqual([1, 1])
  expect(renderedPath(app)).toEqual([[2, 1], [3, 1], [4, 1]])
  await stop.click()

  const touchIds: number[] = []
  stepButton.addEventListener('pointerdown', (event) => {
    if (event.isTrusted && event.pointerType === 'touch') touchIds.push(event.pointerId)
  })
  await cdp().send('Emulation.setTouchEmulationEnabled', { enabled: true })
  try {
    const fixedPoint = center(step.element())
    const editBounds = step.element().getBoundingClientRect().toJSON()
    await tapAt(fixedPoint)
    expect(position()).toEqual([1, 1])
    const pausedBounds = step.element().getBoundingClientRect().toJSON()
    await tapAt(fixedPoint)
    expect(position()).toEqual([2, 1])
    expect(pausedBounds).toEqual(editBounds)
    expect(touchIds).toHaveLength(2)
    expect(new Set(touchIds).size).toBe(2)
    expect(touchIds.every((id) => id > 1)).toBe(true)

    await userEvent.keyboard('{s>3/}')
    expect(position()).toEqual([3, 1])
    await tapAt(fixedPoint)
    expect(position()).toEqual([4, 1])
    expect(renderedPath(app)).toEqual([])
    await expect.element(goal).not.toBeInTheDocument()
    await expect.element(next).toBeVisible()
    await next.click()

    await placeCookie(1, 0)
    await expect.element(cookie).toBeVisible()
    const editPath = renderedPath(app)

    // Sample the start of each new transition while the previous move would still be in flight.
    const stepWhileMoving = () => {
      const previous = robot().getAnimations()[0]!
      previous.currentTime = tuning.tickMs / 3
      stepButton.click()
      robot().getAnimations()[0]!.currentTime = 0
      return pose()
    }

    stepButton.click()
    const first = stepWhileMoving()
    expectTarget(goal.element(), cell(4, 1))
    const second = stepWhileMoving()
    expect(editPath).toEqual([first, second, position()])
    await tapAt(center(stop.element()))
  } finally {
    await cdp().send('Emulation.setTouchEmulationEnabled', { enabled: false })
  }
  expect(position()).toEqual([0, 1])
  expect(cell(1, 0)).toHaveAccessibleName(/^cookie at /)

  await userEvent.keyboard('z')
  const undoPath = renderedPath(app)
  const afterUndo = []
  for (let tick = 0; tick < 3; tick += 1) {
    stepButton.click()
    afterUndo.push(position())
  }
  expect(undoPath).toEqual(afterUndo)
  await stop.click()
  await placeCookie(1, 0)
  stepButton.click()
  stepButton.click()
  stepButton.click()
  for (const effect of robot().getAnimations({ subtree: true })) effect.finish()
  expect(pose()).toEqual([2, 0])
  expect(cell(1, 0)).toHaveAccessibleName('floor at 1, 0')
  expect(await paintedPixels(goal.element(), hideBubbleArt), 'Detour flag glyph after eating the cookie')
    .toBeGreaterThanOrEqual(minimumPaintedPixels)
  await stop.click()

  // Use synchronous clicks and key events under fake timers. Trusted input runs on real timers.
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const editBounds = step.element().getBoundingClientRect().toJSON()
  run.click()
  expect(step.element().getBoundingClientRect().toJSON()).toEqual(editBounds)
  expect(renderedPath(app)).toEqual([[1, 1], [1, 0], [2, 0]])
  vi.advanceTimersByTime(tuning.tickMs)
  expect(renderedPath(app)).toEqual([[1, 0], [2, 0], [3, 0]])
  vi.advanceTimersByTime(tuning.tickMs - 1)
  expect(cookie.query()).not.toBeNull()
  vi.advanceTimersByTime(1)
  expect(position()).toEqual([1, 0])
  expectTarget(goal.element(), cell(4, 1))

  speed.click()
  stepButton.click()
  expect(robot().getAnimations()[0]?.effect?.getComputedTiming().activeDuration).toBeCloseTo(fast)
  expect(position()).toEqual([2, 0])
  expect(step.element().getBoundingClientRect().toJSON()).toEqual(editBounds)
  vi.advanceTimersByTime(tuning.tickMs)
  expect(position()).toEqual([2, 0])
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'r', bubbles: true }))
  vi.advanceTimersByTime(fast - 1)
  expect(position()).toEqual([2, 0])
  vi.advanceTimersByTime(1)
  expect(position()).toEqual([3, 0])
  vi.runAllTimers()
  vi.useRealTimers()
  await next.click()
  speed.click()

  await placeCookie(2, 1)
  const shinyEdit = renderedPath(app)
  const opening = []
  for (let tick = 0; tick < 3; tick += 1) {
    await step.click()
    opening.push(position())
  }
  expect(shinyEdit).toEqual(opening)
  await stop.click()
  await userEvent.click(cell(2, 1))

  await placeCookie(5, 2)
  for (let tick = 0; tick < 3; tick += 1) await step.click()
  expect(position()).toEqual([3, 2])
  const returnPath = renderedPath(app)
  await step.click()
  const first = position()
  const tiePath = renderedPath(app)
  await expect.element(cookie).toBeVisible()

  const actual = []
  for (let tick = 0; tick < 3; tick += 1) {
    await step.click()
    actual.push(position())
  }
  expect(actual).toEqual([[5, 2], [4, 2], [4, 3]])
  expect(returnPath).toEqual([first, ...actual.slice(0, 2)])
  expect(tiePath).toEqual(actual)

  await step.click()
  await step.click()
  await userEvent.keyboard('{Enter>2/}')
  expect(position()).toEqual([6, 2])
  await edit.click()

  await userEvent.click(cell(5, 2))
  await placeCookie(4, 0)
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  run.click()
  vi.advanceTimersByTime(4 * tuning.tickMs)
  expect(position()).toEqual([4, 2])
  vi.advanceTimersByTime(tuning.tickMs)
  const move = robot().getAnimations()[0]!
  for (const effect of robot().getAnimations({ subtree: true })) effect.pause()
  move.currentTime = 0.7 * tuning.tickMs
  expect(center(robot()).y).toBeGreaterThan(center(cell(4, 2)).y)
  expect(center(robot()).y).toBeLessThan(center(cell(4, 3)).y)
  expect(renderedPath(app)).toEqual([[4, 2], [4, 1], [4, 0]])
  const target = cookie.element()
  expectTarget(target, cell(4, 0))

  // Drop the pending playback tick so screenshots all sample the paused crossing.
  vi.useRealTimers()
  const marker = cell(4, 2)
  const hideOrdinal = `${cellSelector(4, 2)}.intent::after { visibility: hidden !important }`
  const hideOrdinals = '.cell.intent::after { visibility: hidden !important }'
  const hideBubble = '.thought-bubble { visibility: hidden !important }'
  // Keep the robot sprite in both comparisons to isolate the bubble's effect.
  const ordinal = await paintedPixels(marker, hideOrdinal, hideBubble)
  expect(ordinal, 'ordinal paint with the bubble hidden').toBeGreaterThanOrEqual(minimumPaintedPixels)
  expect(await paintedPixels(marker, hideOrdinal), 'ordinal paint with the bubble visible')
    .toBeGreaterThanOrEqual(ordinal)
  const glyph = await paintedPixels(target, hideBubbleArt, hideOrdinals)
  expect(glyph, 'bubble glyph paint with ordinals hidden').toBeGreaterThanOrEqual(minimumPaintedPixels)
  expect(await paintedPixels(target, hideBubbleArt), 'bubble glyph paint with ordinals visible')
    .toBeGreaterThanOrEqual(glyph)
  await userEvent.keyboard('Escape')
})
