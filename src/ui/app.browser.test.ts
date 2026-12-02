import type {} from '@vitest/browser-playwright'
import { expect, it, onTestFinished } from 'vitest'
import { cdp, page, userEvent } from 'vitest/browser'
import { tuning } from '../sim/tuning'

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
  const clock = playbackClock(app)

  const controls = page.frameLocator(page.elementLocator(frame))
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
