import type {} from '@vitest/browser-playwright'
import { expect, it, onTestFinished, vi } from 'vitest'
import { cdp, page, userEvent } from 'vitest/browser'
import markup from '../../index.html?raw'
import { chapter1 } from '../sim/levels'
import { tuning } from '../sim/tuning'
import { copy } from './copy'
import { renderedPath, resetBrowserSave } from './progression.browser-fixture'

const base = tuning.tickMs
const fast = base / 2
type Motion = 'no-preference' | 'reduce'

function playbackClock(app: Window) {
  let pending: { id: number; delay: number; run: () => void } | undefined
  let id = 0
  app.setTimeout = (handler, delay = 0, ...args) => {
    if (typeof handler !== 'function') throw new Error('Expected a playback callback')
    expect(pending).toBeUndefined()
    pending = { id: ++id, delay, run: () => handler(...args) }
    return id
  }
  app.clearTimeout = (timerId) => {
    if (pending?.id === timerId) pending = undefined
  }
  return {
    scheduled: () => pending,
    advance(count = 1) {
      for (let step = 0; step < count; step++) {
        const tick = pending
        if (tick === undefined) throw new Error('Expected a scheduled playback tick')
        pending = undefined
        tick.run()
      }
    },
  }
}

async function mountApp(motion: Motion = 'no-preference') {
  await resetBrowserSave()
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
  await expect.element(controls.getByRole('button', { name: copy.actions.run, exact: true })).toBeVisible()
  const clock = playbackClock(app)
  const speed = controls.getByRole('button', { name: /speed/i })
  const expectSpeed = (rate: 1 | 2) => {
    expect(speed).toHaveAccessibleName(new app.RegExp(`${rate}\\s*[×x]`, 'i'))
    expect(speed).toHaveAttribute('aria-pressed', String(rate === 2))
  }
  return { app, clock, controls, speed, expectSpeed, setMotion }
}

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
  expectSpeed(1)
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
    expectSpeed(x === 0 ? 2 : 1)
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
  expectSpeed(2)
  expect(result.hidden).toBe(false)
  expect(centerX(robot)).toBeCloseTo(cellCenter(4), 0)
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
  expectSpeed(1)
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

function coordinates(cell: HTMLElement): [number, number] {
  return [Number(cell.dataset.x), Number(cell.dataset.y)]
}

function expectTarget(bubble: Element, tile: Element): void {
  expect(bubble).toBeVisible()
  const name = tile.getAttribute('aria-label')!.split(' at ')[0]!
  expect(bubble.getAttribute('aria-label')?.toLowerCase()).toContain(name.toLowerCase())
}

async function tapAt(point: Point): Promise<void> {
  const frame = window.frameElement?.getBoundingClientRect()
  const x = (frame?.x ?? 0) + point.x
  const y = (frame?.y ?? 0) + point.y
  await cdp().send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
  await cdp().send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}

it('refreshes the hint under a stationary mouse after placing a tile and settling a Step', async () => {
  const { app, clock, controls } = await mountApp()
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
  await controls.getByRole('group', { name: 'Tile tray' }).getByRole('button', { name: /\bcookie\b/i }).click()
  const square = app.document.querySelector('.cell[data-x="1"][data-y="1"]')!
  const point = pointInPage(square)
  const pathHint = controls.getByText(copy.hints.intent, { exact: true })
  await session.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point })
  await expect.element(pathHint).toBeVisible()
  await session.send('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', buttons: 1, clickCount: 1, ...point })
  await session.send('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', clickCount: 1, ...point })
  expect(square.getAttribute('aria-label')).toMatch(/^cookie\b.*\bnext step\b/i)
  expect(pathHint.query()).toBeVisible()

  await open(chapter1[3].name)
  const bubble = controls.getByRole('img', { name: /\btarget\b.*\bgoal\b/i }).element()
  const before = center(bubble)
  const targetHint = controls.getByText(copy.hints.target, { exact: true })
  await session.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...pointInPage(bubble) })
  await expect.element(targetHint).toBeVisible()
  await userEvent.keyboard('s')
  await bubble.parentElement!.getAnimations()[0]!.finished
  expect(center(bubble).x).toBeGreaterThan(before.x + bubble.getBoundingClientRect().width)
  clock.advance()
  await expect.element(targetHint).not.toBeVisible()
})

it('boots the first level and plays it with keyboard and touch', async () => {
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
  let robot: HTMLElement | undefined
  let playbackTick: TimerHandler | undefined
  let heldTick: { callback: TimerHandler; until: number } | undefined
  // Install before startup so a timer bound by the app still goes through the hold.
  iframe.addEventListener('game-window-created', () => {
    const gameWindow = iframe.contentWindow!
    const setTimeout = gameWindow.setTimeout.bind(gameWindow)
    gameWindow.setTimeout = (handler, delay = 0, ...args) => {
      if (heldTick === undefined && playbackTick !== undefined && handler === playbackTick) {
        heldTick = { callback: handler, until: gameWindow.performance.now() + delay }
        return -1
      }
      const movingRobot = robot
      if (movingRobot === undefined || playbackTick !== undefined || typeof handler !== 'function') {
        return setTimeout(handler, delay, ...args)
      }
      // The callback that paints the first move has already scheduled the second one.
      return setTimeout(function (this: Window, ...timerArgs: unknown[]) {
        const transform = movingRobot.style.transform
        handler.apply(this, timerArgs)
        if (movingRobot.style.transform !== transform) playbackTick ??= handler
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
    { timeout: 5000 },
  ).toBe(chapter1[0].cells.length)

  const gameDocument = iframe.contentDocument!
  const caption = gameDocument.querySelector('#caption')!
  const playfield = gameDocument.querySelector('#playfield')!
  const board = playfield.querySelector<HTMLElement>('.board')!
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

  robot = board.querySelector<HTMLElement>('.robot')!
  const gameWindow = iframe.contentWindow! as Window & typeof globalThis
  const robotTransform = () => gameWindow.getComputedStyle(robot!).transform
  const start = robotTransform()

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
  await expect.poll(robotTransform).not.toBe(start)
  // Sample each frame through the held interval and any finite visibility effects.
  for (;;) {
    expect(runButton.checkVisibility(visibility)).toBe(true)
    if (heldTick && gameWindow.performance.now() >= heldTick.until && !stopIsAnimating()) break
    await new Promise<number>((resolve) => gameWindow.requestAnimationFrame(resolve))
  }
  expect(heldTick.callback, 'the held timer belongs to playback').toBe(playbackTick)
  // Chromium takes touch coordinates in the top-level viewport.
  const { left, top, width, height } = runButton.getBoundingClientRect()
  const runner = window.frameElement!
  const gameFrame = iframe.getBoundingClientRect()
  const testerFrame = runner.getBoundingClientRect()
  const x = testerFrame.left + runner.clientLeft + gameFrame.left + iframe.clientLeft + left + width / 2
  const y = testerFrame.top + runner.clientTop + gameFrame.top + iframe.clientTop + top + height / 2
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await expect.poll(robotTransform).toBe(start)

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
  }, { timeout: 5000 })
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
  const cell = (x: number, y: number) => app.querySelector<HTMLElement>(`.cell[data-x="${x}"][data-y="${y}"]`)!
  const placeCookie = async (x: number, y: number) => {
    await page.getByRole('button', { name: /\bcookie\b/i, disabled: false }).click()
    await userEvent.click(cell(x, y))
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

  // Vitest advances fake timers while waiting for Playwright pointer actions.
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
  await userEvent.keyboard('r')
  vi.advanceTimersByTime(fast - 1)
  expect(position()).toEqual([2, 0])
  vi.advanceTimersByTime(1)
  expect(position()).toEqual([3, 0])
  vi.runAllTimers()
  vi.useRealTimers()
  await next.click()
  speed.click()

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
  move.currentTime = 0.7 * tuning.tickMs
  expect(center(robot()).y).toBeGreaterThan(center(cell(4, 2)).y)
  expect(center(robot()).y).toBeLessThan(center(cell(4, 3)).y)
  expect(renderedPath(app)).toEqual([[4, 2], [4, 1], [4, 0]])
  const target = cookie.element()
  expectTarget(target, cell(4, 0))

  const marker = cell(4, 2)
  const box = marker.getBoundingClientRect()
  const style = getComputedStyle(marker, '::after')
  const width = parseFloat(style.width)
  const height = parseFloat(style.height)
  const ordinal = new DOMRect(
    box.left + marker.clientLeft + parseFloat(style.left),
    box.top + marker.clientTop + marker.clientHeight - parseFloat(style.bottom) - height,
    width,
    height,
  )
  const bubble = target.getBoundingClientRect()
  expect(ordinal.left < bubble.right && ordinal.right > bubble.left &&
    ordinal.top < bubble.bottom && ordinal.bottom > bubble.top).toBe(false)
  await userEvent.keyboard('Escape')
})
