import { expect, it, onTestFinished, vi } from 'vitest'
import { page } from 'vitest/browser'
import markup from '../../index.html?raw'
import { chapter1 } from '../sim/levels'
import { OUTCOMES } from '../sim/model'
import { copy, damageLine } from './copy'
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

async function mountResult() {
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
  Object.defineProperty(app, 'MediaRecorder', { value: undefined })
  const controls = page.frameLocator(page.elementLocator(frame))
  const step = controls.getByRole('button', { name: copy.actions.step, exact: true })
  for (let tick = 0; tick < 4; tick += 1) await step.click()
  expect(share.textContent).toBe(copy.actions.share)
  expectVisibleSingleLine(share)
  return { app, controls, share }
}

it.each([
  { action: copy.actions.edit, level: chapter1[0] },
  { action: copy.actions.next, level: chapter1[1] },
])('can choose $action while the replay is preparing', async ({ action, level }) => {
  const { app, controls, share } = await mountResult()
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

  await controls.getByRole('button', { name: copy.actions.share, exact: true }).click()
  await expect.poll(() => finish).toBeTypeOf('function')
  expect(share.disabled).toBe(true)
  await controls.getByRole('button', { name: action, exact: true }).click()
  expect(share.checkVisibility(visibilityOptions)).toBe(false)
  expect(app.document.querySelector('#caption')?.textContent).toBe(level.caption)
  finish!()
  await finished
  expect(download).not.toHaveBeenCalled()
})

it('offers the prepared file on a fresh tap when activation expires', async () => {
  const { app, controls } = await mountResult()
  let active = false
  const shareFile = vi.fn().mockRejectedValue(new app.DOMException('Canceled', 'AbortError'))
  Object.defineProperties(app.navigator, {
    share: { value: shareFile },
    canShare: { value: () => true },
    userActivation: { get: () => ({ isActive: active }) },
  })
  const download = vi.spyOn(app.HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  onTestFinished(() => download.mockRestore())

  await controls.getByRole('button', { name: copy.actions.share, exact: true }).click()
  const ready = controls.getByRole('button', { name: copy.actions.shareReady, exact: true })
  await expect.element(ready).toBeEnabled()
  expect(shareFile).not.toHaveBeenCalled()

  active = true
  await ready.click()
  await expect.element(controls.getByRole('button', { name: copy.actions.share, exact: true })).toBeEnabled()
  expect(shareFile).toHaveBeenCalledExactlyOnceWith({ files: [expect.any(app.File)], text: 'My robot solved it!' })
  expect(download).not.toHaveBeenCalled()
})
