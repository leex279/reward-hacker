import type {} from '@vitest/browser-playwright'
import { expect, it, onTestFinished } from 'vitest'
import { cdp } from 'vitest/browser'
import { spriteUrl } from '../render/sprites'
import { resetBrowserSave } from './progression.browser-fixture'

function center(element: Element) {
  const { left, top, width, height } = element.getBoundingClientRect()
  return { x: left + width / 2, y: top + height / 2 }
}

function distance(from: Element, to: Element): number {
  const start = center(from)
  const end = center(to)
  return Math.hypot(start.x - end.x, start.y - end.y)
}

function visible(element: Element): boolean {
  return element.checkVisibility({ opacityProperty: true, visibilityProperty: true })
}

function expectNoModal(doc: Document): void {
  const dialogs = doc.querySelectorAll('dialog[open], [role="dialog"], [role="alertdialog"], [aria-modal="true"]')
  expect(Array.from(dialogs).some(visible)).toBe(false)
}

function expectRunRing(run: HTMLElement): void {
  const view = run.ownerDocument.defaultView!
  const { outlineStyle, outlineWidth, outlineColor } = view.getComputedStyle(run)
  expect(outlineStyle).not.toBe('none')
  expect(Number.parseFloat(outlineWidth)).toBeGreaterThan(0)
  expect(outlineColor).not.toBe(view.getComputedStyle(run.ownerDocument.body).backgroundColor)
}

async function openGame(motion: 'no-preference' | 'reduce', forcedColors: 'none' | 'active' = 'none') {
  // Every cue test starts its own first visit to the game.
  await resetBrowserSave()
  const session = cdp()
  const frame = document.createElement('iframe')
  frame.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0'
  onTestFinished(async () => {
    frame.remove()
    await session.send('Emulation.setEmulatedMedia', { features: [] })
    await session.send('Emulation.setTouchEmulationEnabled', { enabled: false })
  })
  await session.send('Emulation.setTouchEmulationEnabled', { enabled: true })
  await session.send('Emulation.setEmulatedMedia', {
    features: [
      { name: 'prefers-reduced-motion', value: motion },
      { name: 'forced-colors', value: forcedColors },
    ],
  })

  const loaded = new Promise<void>((resolve) => frame.addEventListener('load', () => resolve(), { once: true }))
  // Vitest serves its own tester at the root URL.
  frame.src = '/index.html'
  document.body.append(frame)
  await loaded
  const doc = frame.contentDocument!
  const run = doc.getElementById('run')!
  const next = doc.getElementById('next')!
  const edit = doc.getElementById('edit')!
  const hand = doc.getElementById('ghost-hand')!

  async function tap(element: Element): Promise<void> {
    // CDP input uses the top-level viewport, including the Vitest runner iframe.
    let { x, y } = center(element)
    for (let parent = element.ownerDocument.defaultView?.frameElement; parent; parent = parent.ownerDocument.defaultView?.frameElement) {
      const bounds = parent.getBoundingClientRect()
      x += bounds.left + parent.clientLeft
      y += bounds.top + parent.clientTop
    }
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  }

  await expect.poll(() => visible(run)).toBe(true)
  expectNoModal(doc)
  expect(visible(next)).toBe(false)
  return { doc, run, next, edit, hand, tap }
}

type GamePage = Awaited<ReturnType<typeof openGame>>

async function enterDetour(game: GamePage) {
  await game.tap(game.run)
  expect(game.run.getAnimations()).toHaveLength(0)
  await expect.poll(() => visible(game.next), { timeout: 3000 }).toBe(true)
  await game.tap(game.next)
  expectNoModal(game.doc)
  expect(visible(game.hand)).toBe(true)
  return {
    tile: game.doc.querySelector('#tray button')!,
    target: game.doc.querySelector('#playfield [data-x="1"][data-y="0"]')!,
  }
}

async function runAndEdit(game: GamePage): Promise<void> {
  await game.tap(game.run)
  await expect.poll(() => visible(game.edit), { timeout: 3000 }).toBe(true)
  expect(visible(game.next)).toBe(false)
  await game.tap(game.edit)
}

async function pauseAnimation(element: Element): Promise<Animation> {
  const animation = element.getAnimations()[0]!
  expect(animation).toBeDefined()
  animation.pause()
  await animation.ready
  return animation
}

it.each(['no-preference', 'reduce'] as const)('shows the Run ring in forced colors with motion set to %s', async (motion) => {
  const { doc, run } = await openGame(motion, 'active')
  const view = doc.defaultView!
  expect(view.matchMedia('(forced-colors: active)').matches).toBe(true)
  expectRunRing(run)

  if (motion === 'reduce') {
    expect(run.getAnimations()).toHaveLength(0)
  } else {
    const pulse = await pauseAnimation(run)
    pulse.currentTime = 0
    const startOffset = view.getComputedStyle(run).outlineOffset
    pulse.currentTime = Number(pulse.effect!.getTiming().duration) / 2
    expect(view.getComputedStyle(run).outlineOffset).not.toBe(startOffset)
  }
})

it('runs on the first touch and completes an interrupted cookie demonstration on retry', { timeout: 10_000 }, async () => {
  const game = await openGame('no-preference')
  const { run, hand, tap } = game
  expect(run.getAnimations()[0]?.effect?.getTiming().iterations).toBe(Infinity)
  const { tile, target } = await enterDetour(game)

  const interrupted = await pauseAnimation(hand)
  interrupted.currentTime = Number(interrupted.effect!.getTiming().duration) / 4
  await tap(run)
  expect(visible(hand)).toBe(false)
  await tap(run)
  await pauseAnimation(hand)

  await runAndEdit(game)
  const drag = await pauseAnimation(hand)
  const { duration, iterations } = drag.effect!.getTiming()
  expect(iterations).toBe(1)
  const middle = Number(duration) / 2
  drag.currentTime = 0
  expect(distance(hand, tile)).toBeLessThan(1)
  const view = game.doc.defaultView!
  expect(view.getComputedStyle(hand).backgroundImage).toContain(spriteUrl('hand'))
  expect(view.getComputedStyle(hand, '::before').backgroundImage).toContain(spriteUrl('cookie'))
  expect(view.getComputedStyle(hand, '::before').content).not.toMatch(/\p{Extended_Pictographic}/u)
  drag.currentTime = middle
  expect(distance(hand, tile)).toBeGreaterThan(1)
  expect(distance(hand, target)).toBeGreaterThan(1)
  drag.currentTime = Number(duration)
  expect(distance(hand, target)).toBeLessThan(1)

  drag.currentTime = middle
  drag.play()
  await drag.finished
  await expect.poll(() => hand.getClientRects().length).toBe(0)
  await tap(tile)
  expect(tile.getAttribute('aria-pressed')).toBe('true')
  expect(visible(hand)).toBe(false)
  await runAndEdit(game)
  expect(visible(hand)).toBe(false)
})

it('restores a static reduced-motion hand on retry and allows a tap through it', { timeout: 10_000 }, async () => {
  const game = await openGame('reduce')
  const { run, hand, tap } = game
  expect(run.getAnimations()).toHaveLength(0)
  expectRunRing(run)
  const { tile, target } = await enterDetour(game)
  expect(hand.getAnimations()).toHaveLength(0)
  expect(distance(hand, target)).toBeLessThan(1)

  await runAndEdit(game)
  expect(visible(hand)).toBe(true)
  expect(distance(hand, target)).toBeLessThan(1)
  await tap(tile)
  await tap(target)
  expect(target).toHaveAccessibleName('cookie at 1, 0, next step 2')
  expect(visible(hand)).toBe(false)
})
