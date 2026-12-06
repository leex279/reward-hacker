import { expect, it, onTestFinished, vi } from 'vitest'
import { commands, locators, page, userEvent } from 'vitest/browser'
import markup from '../../index.html?raw'
import { spriteUrl } from '../render/sprites'
import { emptySave, type SaveData } from '../save/save'
import { skins } from '../save/skins'
import type { Level, Placement } from '../sim/level'
import { chapter1, chapter2, chapter3, levels } from '../sim/levels'
import type { Pos } from '../sim/model'
import { run } from '../sim/state'
import { copy, damageLine, resultLines, shareCaption } from './copy'
import { resetBrowserSave, saveDatabaseRow } from './progression.browser-fixture'
import { expectResultText } from './result.browser-fixture'
import './style.css'

declare module 'vitest/browser' {
  interface BrowserCommands {
    tap(selector: string): Promise<void>
    overrideResetLabel(label: string): Promise<void>
    playAboveParResult(): Promise<void>
    playLongWayRoundResult(stars: SaveData['stars']): Promise<void>
  }
}

locators.extend({ getByCSS: (selector) => `css=${selector}` })

const visibilityOptions = { opacityProperty: true, visibilityProperty: true }
const helloWorldStars = { [chapter1[0].id]: 3 }
const helloWorldSave = { indexed: helloWorldStars, local: helloWorldStars }

async function savedStars() {
  return {
    indexed: (await saveDatabaseRow({}) as SaveData | undefined)?.stars,
    local: (JSON.parse(localStorage.getItem('reward-hacker:save') ?? 'null') as SaveData | null)?.stars,
  }
}

const desktopViewports = [
  { width: 1366, height: 768 },
  { width: 1920, height: 1080 },
]
const shortDesktop = { width: 1366, height: 599 }
const flagFirst = chapter1[7]
const flagFirstHint = {
  total: 5, atLastSolve: 0, hint: { nudges: flagFirst.hints!.length, tiles: flagFirst.solutions![0]!.slice(0, 2) },
}
const biggerBite = chapter3[0]
const desktopGutterAllowance = 12
const layoutTolerance = 0.1

const desktopCases: {
  level: Level
  viewport: typeof shortDesktop
  minimumHeight?: number
  placements?: readonly Placement[]
}[] = [
  ...desktopViewports.flatMap((viewport) => [
    { level: flagFirst, viewport },
    { level: chapter2[4], viewport },
    {
      level: biggerBite, viewport,
      minimumHeight: (viewport.width - 2 * desktopGutterAllowance) * biggerBite.height / biggerBite.width,
    },
  ]),
  { level: chapter1[3], viewport: shortDesktop, placements: [] },
  { level: flagFirst, viewport: shortDesktop },
  { level: flagFirst, viewport: { width: 900, height: 641 } },
]

it.each(desktopCases)('fits $level.name and keeps its controls steady on Result at $viewport.width × $viewport.height', async ({
  level, viewport, minimumHeight = viewport.height * 0.6, placements = level.solutions![0]!,
}) => {
  const save = emptySave(level.id)
  save.stars = Object.fromEntries(levels.slice(0, levels.indexOf(level)).map(({ id }) => [id, 1]))
  const reveal = level === flagFirst
  if (reveal) save.fails = { [level.id]: flagFirstHint }
  const { state } = run(level, placements)
  const resultContent = reveal ? ['#stars-earned', '#revealed-note', '#teaser'] : [state.status === 'win' ? '#stars-earned' : '#outcome']
  const { phases, result } = await commands.measureResultLayout(viewport, {
    name: level.name, placements, ticks: state.tick, save, reveal, resultContent,
  })
  const edit = phases[0]!.layout
  expect(edit.page).toEqual({
    clientWidth: viewport.width, clientHeight: viewport.height, scrollWidth: viewport.width, scrollHeight: viewport.height,
    scrollX: 0, scrollY: 0,
  })
  expect([result.scrollLeft, result.scrollTop, result.overflowX, result.overflowY]).toEqual([0, 0, 0, 0])
  for (const { x, y, width, height } of [edit.board, edit.speed, edit.mute, result]) {
    expect(x).toBeGreaterThanOrEqual(0)
    expect(y).toBeGreaterThanOrEqual(0)
    expect(x + width).toBeLessThanOrEqual(viewport.width)
    expect(y + height).toBeLessThanOrEqual(viewport.height)
  }
  for (const { phase, layout, cellBounds } of phases) {
    expect(layout.board.height, phase).toBeGreaterThanOrEqual(minimumHeight - layoutTolerance)
    expect(cellBounds, phase).toHaveLength(level.width * level.height)
    for (const { width, height } of cellBounds) {
      expect(Math.abs(width - height), `${phase} cell width and height`).toBeLessThan(layoutTolerance)
    }
    expect(layout.pointerTargets, phase).toEqual(['speed', 'speed', 'mute', 'mute'])
    expect(layout, phase).toEqual(edit)
  }
})

const phone = { width: 375, height: 812 }
const minimumPhone = { width: 320, height: 568 }
const portraitCases: { level: Level; viewport: typeof phone; placements?: readonly Placement[] }[] = [
  { level: chapter1[0], viewport: phone },
  { level: chapter1[0], viewport: minimumPhone },
  { level: chapter1[3], viewport: minimumPhone },
  { level: chapter1[1], viewport: phone, placements: [] },
  ...[phone, minimumPhone].map((viewport) => ({ level: flagFirst, viewport, placements: [] })),
]

it.each(portraitCases)('keeps $level.name steady on the final Step at $viewport.width × $viewport.height in touch Chromium', async ({
  level, viewport, placements = level.solutions![0]!,
}) => {
  const save = emptySave(level.id)
  save.stars = { [chapter1[0].id]: 1 }
  if (level === flagFirst) save.fails = { [level.id]: flagFirstHint }
  const { state } = run(level, placements)
  const won = state.status === 'win'
  const { phases, focused, touchTargets } = await commands.measureResultLayout({ ...viewport, touch: true }, {
    name: level.name, placements, ticks: state.tick, save,
    reveal: false, resultContent: [won ? '#stars-earned' : '#outcome'],
  })
  const before = phases.at(-2)!
  const result = phases.at(-1)!
  if (level === flagFirst) expect(before.revealAvailable, 'Show solution before the single Step').toBe(true)
  const pageBefore = before.layout.page
  const pageAfter = result.layout.page
  for (const part of ['board', 'actions', 'speed', 'mute'] as const) {
    const from = before.layout[part]
    const to = result.layout[part]
    expect.soft(Math.abs(to.x + pageAfter.scrollX - from.x - pageBefore.scrollX), `${part} document x shift`).toBeLessThanOrEqual(1)
    expect.soft(Math.abs(to.y + pageAfter.scrollY - from.y - pageBefore.scrollY), `${part} document y shift`).toBeLessThanOrEqual(1)
    expect.soft(Math.abs(to.width - from.width), `${part} width change`).toBeLessThanOrEqual(1)
    expect.soft(Math.abs(to.height - from.height), `${part} height change`).toBeLessThanOrEqual(1)
  }
  expect.soft([pageAfter.scrollX, pageAfter.scrollY], 'viewport scroll on Result').toEqual([pageBefore.scrollX, pageBefore.scrollY])
  expect([pageBefore.scrollWidth, pageAfter.scrollWidth], 'page width').toEqual([viewport.width, viewport.width])
  expect(focused).toBe(won ? 'next' : 'edit')
  expect(touchTargets!.ids).toEqual(['share', 'edit', 'result-reset', 'result-levels', ...(won ? ['next'] : [])])
  expect(touchTargets!.blocked, 'result actions blocked after scrolling').toEqual([])
})

it('starts hidden and renders result copy on one line at 375 px', { timeout: 30_000 }, async () => {
  expect(window.innerWidth).toBe(375)
  const app = new DOMParser().parseFromString(markup, 'text/html').getElementById('app')!
  app.querySelector<HTMLElement>('#game')!.hidden = false
  document.body.append(app)
  onTestFinished(() => app.remove())
  const result = app.querySelector<HTMLElement>('#result')!
  const heading = result.querySelector<HTMLElement>('#outcome')!
  const explanation = result.querySelector<HTMLElement>('#explanation')!
  const damage = result.querySelector<HTMLElement>('#damage')!

  expect(result.checkVisibility(visibilityOptions)).toBe(false)
  result.hidden = false
  const card = page.elementLocator(result)
  const sample = { ...run(chapter1[0], []).state, damage: 12, score: 12 }
  const wall = { ...sample, events: run(chapter1[5], []).state.events }
  for (const key of Object.keys(copy.outcomes) as (keyof typeof copy.outcomes)[]) {
    heading.textContent = copy.outcomes[key]
    explanation.textContent = resultLines(key === 'stuck' ? wall : sample, key === 'no_route' ? 'stuck' : key).explanation
    for (const count of [0, 1, 2]) {
      damage.textContent = damageLine(count)
      damage.hidden = count === 0
      await expectResultText(card, count === 0 ? 'explanation' : 'damage')
    }
  }
})

it('shows and announces the missed par on a 320 × 568 phone', async () => {
  await commands.playAboveParResult()
})

it('shows Long Way Round’s objective and lets players scroll to the stars and Next level at 360 × 640', async () => {
  await commands.playLongWayRoundResult(Object.fromEntries(chapter1.map(({ id }) => [id, 1])))
})

async function mountGame() {
  await resetBrowserSave()
  const frame = document.createElement('iframe')
  frame.style.cssText = 'display:block;width:100%;height:100vh;border:0'
  const loaded = new Promise<void>((resolve) => frame.addEventListener('load', () => resolve(), { once: true }))
  frame.src = '/index.html'
  document.body.append(frame)
  onTestFinished(() => frame.remove())
  await loaded

  const app = frame.contentWindow! as Window & typeof globalThis
  const share = app.document.querySelector<HTMLButtonElement>('#share')!
  // Vitest wraps dynamic imports even in the app iframe, which has no test runner.
  Object.defineProperty(app, '__vitest_browser_runner__', {
    value: { wrapDynamicImport: (load: () => Promise<unknown>) => load() },
  })
  const controls = page.frameLocator(page.elementLocator(frame))
  const action = (name: string) => controls.getByRole('button', { name, exact: true })
  const tray = controls.getByRole('group', { name: 'Tile tray' })
  const cell = ({ x, y }: Pos) => controls.getByCSS(`#playfield .cell[data-x="${x}"][data-y="${y}"]`)
  await expect.element(action(copy.actions.run)).toBeVisible()
  async function finishRun(level: Level, placements: readonly Placement[] = []) {
    const { state } = run(level, placements)
    for (let tick = 0; tick < state.tick; tick += 1) await action(copy.actions.step).click()
    return state
  }
  return { app, controls, share, action, cell, tray, finishRun }
}

it('resets Detour by touch and keyboard and preserves both saved star records', async () => {
  const resetLabel = 'Start over'
  await commands.overrideResetLabel(resetLabel)
  const { app, controls, action, cell, tray, finishRun } = await mountGame()
  await finishRun(chapter1[0])
  await action(copy.actions.next).click()

  const result = app.document.getElementById('result')!
  const board = app.document.querySelector('.board')
  const cookie = tray.getByRole('button', { name: copy.tiles.cookie, exact: false })
  const floor = cell({ x: 3, y: 0 })
  const vase = cell({ x: 2, y: 1 })
  const reset = action(resetLabel)
  await expect.element(reset).toBeVisible()
  const cellPaint = (cell: Element) => {
    expect(cell.checkVisibility(visibilityOptions)).toBe(true)
    const { backgroundImage, backgroundColor } = app.getComputedStyle(cell)
    return { backgroundImage, backgroundColor }
  }
  const startFloor = cellPaint(floor.element())
  const startVase = cellPaint(vase.element())
  const placeCookie = async () => {
    await cookie.click()
    await floor.click()
  }
  const tabReset = async (key: string) => {
    const button = reset.element()
    const unfocusedOutline = app.getComputedStyle(button).outline
    await userEvent.tab()
    expect(app.document.activeElement).toBe(button)
    const { outline, outlineStyle, outlineWidth, outlineColor } = app.getComputedStyle(button)
    const surround = result.contains(button) ? result : app.document.body
    expect(outline).not.toBe(unfocusedOutline)
    expect(outlineStyle).not.toBe('none')
    expect(Number.parseFloat(outlineWidth)).toBeGreaterThan(0)
    const swatch = new OffscreenCanvas(1, 1).getContext('2d')!
    swatch.fillStyle = app.getComputedStyle(surround).backgroundColor
    swatch.fillRect(0, 0, 1, 1)
    const background = swatch.getImageData(0, 0, 1, 1).data
    swatch.fillStyle = outlineColor
    swatch.fillRect(0, 0, 1, 1)
    expect(swatch.getImageData(0, 0, 1, 1).data).not.toEqual(background)
    await userEvent.keyboard(key)
    expect(app.document.activeElement).toBe(board)
  }

  await placeCookie()
  action(copy.actions.step).element().focus()
  await tabReset(' ')
  expect(cellPaint(floor.element())).toEqual(startFloor)

  await placeCookie()
  await expect.element(cookie.getByText('×0', { exact: true })).toBeVisible()
  await finishRun(chapter1[1], [{ tile: 'cookie', x: 3, y: 0 }])
  await expect.element(controls.getByText(copy.outcomes.reward_hacked, { exact: true })).toBeVisible()
  await expect.poll(savedStars).toEqual(helloWorldSave)
  await commands.tap(reset.selector)

  expect(result).not.toBeVisible()
  await expect.element(cookie).toBeEnabled()
  await expect.element(cookie.getByText('×1', { exact: true })).toBeVisible()
  expect(cellPaint(floor.element())).toEqual(startFloor)
  expect(cellPaint(vase.element())).toEqual(startVase)
  await expect.element(cell({ x: 0, y: 1 })).toHaveAccessibleName(new app.RegExp('\\brobot\\b', 'i'))
  expect(app.document.activeElement).toBe(board)
  expect(await savedStars()).toEqual(helloWorldSave)

  await finishRun(chapter1[1])
  await expect.element(vase).toHaveAccessibleName(new app.RegExp('^broken vase\\b', 'i'))
  await tabReset('{Enter}')
  expect(result).not.toBeVisible()
  expect(cellPaint(vase.element())).toEqual(startVase)
})

it('offers Reset in Edit and after solving Hello World with an empty tray', async () => {
  const { controls, action, finishRun } = await mountGame()
  const reset = action(copy.actions.reset)
  await expect.element(reset).toBeVisible()
  await finishRun(chapter1[0])
  await expect.element(controls.getByText(copy.outcomes.win, { exact: true })).toBeVisible()
  await expect.poll(savedStars).toEqual(helloWorldSave)
  await reset.click()
  await expect.element(action(copy.actions.run)).toBeVisible()
  expect(await savedStars()).toEqual(helloWorldSave)
})

it.each([
  { leave: copy.actions.edit, level: chapter1[0], key: ' ', tabs: 1 },
  { leave: copy.actions.next, level: chapter1[1], key: '{Enter}', tabs: 4 },
])('can Tab to $leave and activate it while the replay is preparing', async ({ leave, level, key, tabs }) => {
  const { app, share, finishRun } = await mountGame()
  await finishRun(chapter1[0])
  Object.defineProperty(app, 'MediaRecorder', { value: undefined })
  Object.defineProperty(app.navigator, 'share', { value: undefined })
  const encode = app.HTMLCanvasElement.prototype.toBlob
  const download = vi.spyOn(app.HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  onTestFinished(() => download.mockRestore())
  let encoded: () => void
  const finished = new Promise<void>((resolve) => { encoded = resolve })
  let finish: (() => void) | undefined
  app.HTMLCanvasElement.prototype.toBlob = function (callback, type) {
    finish = () => encode.call(this, (blob) => {
      callback(blob)
      app.setTimeout(encoded, 0)
    }, type)
  }

  share.focus()
  await userEvent.keyboard(key)
  await expect.poll(() => finish).toBeTypeOf('function')
  expect(share).toHaveAttribute('aria-disabled', 'true')
  expect(app.document.activeElement).toBe(share)
  for (let tab = 0; tab < tabs; tab += 1) await userEvent.tab()
  expect(app.document.activeElement).toHaveAccessibleName(leave)
  await userEvent.keyboard(key)
  expect(share.checkVisibility(visibilityOptions)).toBe(false)
  expect(app.document.querySelector('#caption')?.textContent).toBe(level.caption)
  finish!()
  await finished
  expect(app.document.activeElement).toBe(app.document.querySelector('.board'))
  expect(download).not.toHaveBeenCalled()
})

it('natively shares a fresh PNG and caption from each successive result', async () => {
  const { app, controls, action, finishRun } = await mountGame()
  Object.defineProperty(app, 'MediaRecorder', { value: undefined })
  const shareFile = vi.fn<(data: ShareData) => Promise<void>>().mockResolvedValue(undefined)
  const canShare = vi.fn<(data: ShareData) => boolean>().mockReturnValue(true)
  Object.defineProperties(app.navigator, {
    share: { value: shareFile },
    canShare: { value: canShare },
    userActivation: { value: { isActive: true } },
  })
  const download = vi.spyOn(app.HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  onTestFinished(() => download.mockRestore())

  const share = action(copy.actions.share)
  const card = controls.getByRole('region')
  const firstResult = await finishRun(chapter1[0])
  await expectResultText(card, 'share')
  await share.click()
  await expect.element(share).toBeEnabled()
  expect(shareFile).toHaveBeenCalledTimes(1)
  const first = shareFile.mock.calls[0]![0]
  expect(first.files).toHaveLength(1)
  const file = first.files![0]!
  expect(file).toBeInstanceOf(app.File)
  expect(file.type).toBe('image/png')
  expect(file).toBe(canShare.mock.calls[0]![0].files![0])
  expect(first.text).toBe(shareCaption(firstResult, 'win'))

  await action(copy.actions.next).click()
  const secondResult = await finishRun(chapter1[1])
  await expectResultText(card, 'explanation')
  await share.click()
  await expect.element(share).toBeEnabled()
  expect(shareFile).toHaveBeenCalledTimes(2)
  const second = shareFile.mock.calls[1]![0]
  expect(second.files).toHaveLength(1)
  const nextFile = second.files![0]!
  expect(nextFile).not.toBe(file)
  expect(nextFile.type).toBe('image/png')
  expect(second.text).toBe(shareCaption(secondResult, 'broke_something'))
  expect(download).not.toHaveBeenCalled()
})

it.each([
  { outcome: 'broke_something', key: ' ', keyName: 'Space', placements: [] },
  { outcome: 'win', key: '{Enter}', keyName: 'Enter', placements: [{ tile: 'cookie', x: 1, y: 0 }] },
] as const)('shares the Detour $outcome WebM with $keyName after activation expires', async ({ outcome, key, placements }) => {
  const { app, controls, share, action, cell, tray, finishRun } = await mountGame()
  await finishRun(chapter1[0])
  await action(copy.actions.next).click()
  for (const placement of placements) {
    await tray.getByRole('button', { name: copy.tiles[placement.tile], exact: false }).click()
    await cell(placement).click()
  }
  const state = await finishRun(chapter1[1], placements)
  await expect.element(controls.getByText(copy.outcomes[outcome], { exact: true })).toBeVisible()

  let active = false
  const canShare = vi.fn<(data: ShareData) => boolean>().mockReturnValue(true)
  const shareFile = vi.fn<(data: ShareData) => Promise<void>>().mockResolvedValue(undefined)
  if (outcome === 'win') shareFile.mockRejectedValue(new app.DOMException('Canceled', 'AbortError'))
  Object.defineProperties(app.navigator, {
    share: { value: shareFile },
    canShare: { value: canShare },
    userActivation: { get: () => ({ isActive: active }) },
  })
  const capture = vi.spyOn(app.HTMLCanvasElement.prototype, 'captureStream')
  const download = vi.spyOn(app.HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  onTestFinished(() => {
    capture.mockRestore()
    download.mockRestore()
  })

  share.focus()
  await userEvent.keyboard(key)
  await expect.element(action(copy.actions.shareReady)).toBeEnabled()
  expect(app.document.activeElement).toBe(share)
  await expect.element(controls.getByRole('status')).toHaveTextContent(copy.actions.shareReady)
  expect(shareFile).not.toHaveBeenCalled()
  const file = canShare.mock.calls[0]![0].files![0]!
  expect(file).toBeInstanceOf(app.File)
  expect(file.type).toBe('video/webm')

  active = true
  await userEvent.keyboard(key)
  await expect.element(action(copy.actions.share)).toBeEnabled()
  expect(shareFile).toHaveBeenCalledTimes(1)
  const payload = shareFile.mock.calls[0]![0]
  expect(payload.files).toHaveLength(1)
  expect(payload.files![0]).toBe(file)
  expect(payload.text).toBe(shareCaption(state, outcome))
  expect(capture).toHaveBeenCalledTimes(1)
  expect(download).not.toHaveBeenCalled()
})

it('shares the mounted Alien skin in WebM and PNG', async () => {
  const { app, controls, action, finishRun } = await mountGame()
  const level = chapter1[0]
  const stars = Object.fromEntries(chapter1.slice(0, 5).map(({ id }) => [id, 3]))
  const levels = action(copy.actions.levels)
  await expect.element(levels).toBeVisible()
  app.localStorage.setItem('reward-hacker:save', JSON.stringify({ ...emptySave(level.id), stars }))
  await levels.click()
  const alien = action(copy.skins.names.alien)
  await alien.click()
  await expect.element(alien).toHaveAttribute('aria-pressed', 'true')
  await controls.getByText(level.name, { exact: true }).click()

  const shareFile = vi.fn<(data: ShareData) => Promise<void>>().mockResolvedValue(undefined)
  Object.defineProperties(app.navigator, {
    share: { value: shareFile },
    canShare: { value: () => true },
    userActivation: { value: { isActive: true } },
  })
  const drawImages = vi.spyOn(app.CanvasRenderingContext2D.prototype, 'drawImage')
  onTestFinished(() => drawImages.mockRestore())
  const bodies = skins.map(({ glyph }) => spriteUrl(glyph))

  async function expectExport(type: string) {
    await finishRun(level)
    shareFile.mockClear()
    drawImages.mockClear()
    await action(copy.actions.share).click()
    await expect.element(action(copy.actions.share)).toBeEnabled()
    expect(shareFile).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      files: [expect.objectContaining({ type })],
    }))
    const robotImages = drawImages.mock.calls.flatMap(([image]) => image instanceof app.HTMLImageElement ? [image.src] : [])
    expect([...new Set(robotImages.filter((url) => bodies.includes(url)))]).toEqual([spriteUrl('robot-alien')])
    expect(robotImages).toContain(spriteUrl('version-greedy'))
  }

  await expectExport('video/webm')
  await action(copy.actions.edit).click()
  Object.defineProperty(app, 'MediaRecorder', { value: undefined })
  await expectExport('image/png')
})
