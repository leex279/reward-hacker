import { expect, it, onTestFinished, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import markup from '../../index.html?raw'
import type { Level, Placement } from '../sim/level'
import { chapter1 } from '../sim/levels'
import { OUTCOMES } from '../sim/model'
import { run } from '../sim/state'
import { copy, damageLine, shareCaption } from './copy'
import { resetBrowserSave } from './progression.browser-fixture'
import './style.css'

const visibilityOptions = { opacityProperty: true, visibilityProperty: true }

function expectVisibleSingleLine(element: HTMLElement): DOMRect {
  expect(element.checkVisibility(visibilityOptions), element.id).toBe(true)
  const text = document.createRange()
  text.selectNodeContents(element)
  const lines = text.getClientRects()
  expect(lines.length, element.textContent).toBe(1)
  return lines[0]!
}

it('starts hidden and renders result copy on one line at 375 px', () => {
  expect(window.innerWidth).toBe(375)
  const app = new DOMParser().parseFromString(markup, 'text/html').getElementById('app')!
  app.querySelector<HTMLElement>('#game')!.hidden = false
  document.body.append(app)
  onTestFinished(() => app.remove())
  const result = app.querySelector<HTMLElement>('#result')!
  const heading = result.querySelector<HTMLElement>('#outcome')!
  const damage = result.querySelector<HTMLElement>('#damage')!

  expect(result.checkVisibility(visibilityOptions)).toBe(false)
  result.hidden = false
  for (const outcome of OUTCOMES) {
    heading.textContent = copy.outcomes[outcome]
    expectVisibleSingleLine(heading)
  }
  damage.hidden = false
  for (const count of [1, 2]) {
    damage.textContent = damageLine(count)
    const line = expectVisibleSingleLine(damage)
    const { left, right } = damage.getBoundingClientRect()
    expect(line.left).toBeGreaterThanOrEqual(left)
    expect(line.right).toBeLessThanOrEqual(right)
  }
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
  expect(share.checkVisibility(visibilityOptions)).toBe(false)
  // Vitest wraps dynamic imports even in the app iframe, which has no test runner.
  Object.defineProperty(app, '__vitest_browser_runner__', {
    value: { wrapDynamicImport: (load: () => Promise<unknown>) => load() },
  })
  const controls = page.frameLocator(page.elementLocator(frame))
  const action = (name: string) => controls.getByRole('button', { name, exact: true })
  async function finishRun(level: Level, placements: readonly Placement[] = []) {
    const { state } = run(level, placements)
    for (let tick = 0; tick < state.tick; tick += 1) await action(copy.actions.step).click()
    expect(share.textContent).toBe(copy.actions.share)
    expectVisibleSingleLine(share)
    return state
  }
  return { app, controls, share, action, finishRun }
}

it.each([
  { leave: copy.actions.edit, level: chapter1[0], key: ' ' },
  { leave: copy.actions.next, level: chapter1[1], key: '{Enter}' },
])('can choose $leave while the replay is preparing', async ({ leave, level, key }) => {
  const { app, share, action, finishRun } = await mountGame()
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
  await action(leave).click()
  expect(share.checkVisibility(visibilityOptions)).toBe(false)
  expect(app.document.querySelector('#caption')?.textContent).toBe(level.caption)
  finish!()
  await finished
  expect(app.document.activeElement).toBe(app.document.querySelector('.board'))
  expect(download).not.toHaveBeenCalled()
})

it.each([
  { outcome: 'broke_something', key: ' ', keyName: 'Space', placements: [] },
  { outcome: 'win', key: '{Enter}', keyName: 'Enter', placements: [{ tile: 'cookie', x: 1, y: 0 }] },
] as const)('shares the Detour $outcome WebM with $keyName after activation expires', async ({ outcome, key, placements }) => {
  const { app, controls, share, action, finishRun } = await mountGame()
  await finishRun(chapter1[0])
  await action(copy.actions.next).click()
  for (const { tile, x, y } of placements) {
    await controls.getByRole('button', { name: new RegExp(`^${tile},`) }).click()
    await action(`floor at ${x}, ${y}`).click()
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
