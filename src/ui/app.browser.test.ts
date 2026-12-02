import type {} from '@vitest/browser-playwright'
import { expect, it, onTestFinished, vi } from 'vitest'
import { cdp, page, userEvent } from 'vitest/browser'
import { tuning } from '../sim/tuning'

const base = tuning.tickMs
const fast = base / 2

async function mountApp(motion: 'no-preference' | 'reduce' = 'no-preference') {
  const session = cdp()
  onTestFinished(async () => { await session.send('Emulation.setEmulatedMedia', { features: [] }) })
  await session.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: motion }] })

  const frame = document.createElement('iframe')
  frame.style.cssText = 'display:block;width:100%;height:100vh;border:0'
  const loaded = new Promise<void>((resolve) => frame.addEventListener('load', () => resolve(), { once: true }))
  frame.src = '/index.html'
  document.body.append(frame)
  onTestFinished(() => { frame.remove() })
  await loaded

  // Keep the app clock controllable across real Playwright interactions.
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  onTestFinished(() => { vi.useRealTimers() })
  const app = frame.contentWindow! as Window & typeof globalThis
  app.setTimeout = window.setTimeout.bind(window)
  app.clearTimeout = window.clearTimeout.bind(window)

  const controls = page.frameLocator(page.elementLocator(frame))
  const speed = controls.getByRole('button', { name: /speed/i })
  const expectSpeed = (rate: 1 | 2) => {
    expect(speed).toHaveAccessibleName(new app.RegExp(`${rate}\\s*[×x]`, 'i'))
    expect(speed).toHaveAttribute('aria-pressed', String(rate === 2))
  }
  return { app, controls, speed, expectSpeed }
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
  const { app, controls, speed, expectSpeed } = await mountApp()
  const doc = app.document
  const robot = doc.querySelector('.robot')!
  const speedButton = doc.querySelector('#speed')!
  const result = doc.querySelector<HTMLElement>('#result')!
  const cellCenter = (x: number) => centerX(doc.querySelector(`.cell[data-x="${x}"][data-y="1"]`)!)
  const advance = (ms: number) => vi.advanceTimersByTime(ms)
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
  expect(doc.activeElement).toBe(speedButton)
  advance(base - 1)
  expect(centerX(robot)).toBeCloseTo(cellCenter(0), 0)
  advance(1)

  for (const [x, duration] of [base, fast].entries()) {
    const midpoint = (cellCenter(x) + cellCenter(x + 1)) / 2
    const effects = tickEffects(robot, duration)
    for (const effect of effects) effect.pause()
    await Promise.all(effects.map((effect) => effect.ready))
    for (const effect of effects) effect.currentTime = 0
    expect(centerX(robot)).toBeCloseTo(cellCenter(x), 0)
    const elapsed = Math.floor(duration / 2)
    advance(elapsed)
    for (const effect of effects) effect.currentTime = duration / 2
    expect(centerX(robot)).toBeCloseTo(midpoint, 0)

    await speed.click()
    expectSpeed(x === 0 ? 2 : 1)
    tickEffects(robot, duration)
    expect(centerX(robot)).toBeCloseTo(midpoint, 0)
    advance(Math.floor(duration) - elapsed - 1)
    expect(centerX(robot)).toBeCloseTo(midpoint, 0)
    for (const effect of effects) effect.play()
    expect(await arrivedAt(effects)).toBeCloseTo(cellCenter(x + 1), 0)
    advance(1)
  }

  expect(await arrivedAt(tickEffects(robot, base))).toBeCloseTo(cellCenter(3), 0)
  advance(base)
  expect(await arrivedAt(tickEffects(robot, base))).toBeCloseTo(cellCenter(4), 0)
  advance(base - 1)
  expect(result.hidden).toBe(true)
  advance(1)
  expect(result.hidden).toBe(false)
  expect(doc.activeElement).toBe(speedButton)
  await userEvent.keyboard(' ')
  expectSpeed(2)
  expect(result.hidden).toBe(false)
  expect(centerX(robot)).toBeCloseTo(cellCenter(4), 0)
})

it.each(['no-preference', 'reduce'] as const)('leaves the finished eat cue idle when result speed changes with %s motion', async (motion) => {
  const { app, controls, expectSpeed } = await mountApp(motion)
  const doc = app.document
  const run = doc.querySelector<HTMLButtonElement>('#run')!
  const speed = doc.querySelector<HTMLButtonElement>('#speed')!
  const result = doc.querySelector<HTMLElement>('#result')!
  speed.click()
  run.click()
  vi.advanceTimersByTime(5 * Math.floor(fast))
  await controls.getByRole('button', { name: /next/i }).click()

  const robot = doc.querySelector('.robot')!
  const icon = robot.querySelector('.robot-icon')!
  doc.querySelector<HTMLButtonElement>('.tray-tile')!.click()
  doc.querySelector<HTMLButtonElement>('.cell[data-x="3"][data-y="1"]')!.click()
  run.click()
  vi.advanceTimersByTime(4 * Math.floor(fast))
  expect(icon.getAnimations().some((effect) => effect.playState === 'running')).toBe(true)
  for (const effect of robot.getAnimations({ subtree: true })) effect.finish()
  vi.advanceTimersByTime(Math.floor(fast))
  expect(result.hidden).toBe(false)
  expect(icon.getAnimations().some((effect) => effect.playState === 'running')).toBe(false)

  speed.click()
  expect(icon.getAnimations().some((effect) => effect.playState === 'running')).toBe(false)
  expectSpeed(1)
  expect(result.hidden).toBe(false)
})
