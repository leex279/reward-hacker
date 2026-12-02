import type {} from '@vitest/browser-playwright'
import { expect, it, onTestFinished, vi } from 'vitest'
import { cdp, page, userEvent } from 'vitest/browser'
import markup from '../../index.html?raw'
import { tuning } from '../sim/tuning'
import { copy } from './copy'

type Point = { x: number; y: number }

function center(element: Element): Point {
  const { x, y, width, height } = element.getBoundingClientRect()
  return { x: x + width / 2, y: y + height / 2 }
}

function coordinates(cell: HTMLElement): [number, number] {
  return [Number(cell.dataset.x), Number(cell.dataset.y)]
}

function renderedPath(app: HTMLElement) {
  const dots = Array.from(app.querySelectorAll<HTMLElement>('.cell.intent')).flatMap((cell) => {
    const style = getComputedStyle(cell, '::after')
    expect(style.content).not.toBe('none')
    expect(style.display).not.toBe('none')
    expect(style.visibility).toBe('visible')
    expect(Number(style.opacity)).toBeGreaterThan(0)
    const marks = style.content.normalize('NFKC')
      .replace(/[❶-❿]/g, (dot) => String('❶❷❸❹❺❻❼❽❾❿'.indexOf(dot) + 1))
      .match(/\d+/g) ?? []
    expect(marks.length).toBeGreaterThan(0)
    return marks.map((mark) => ({ order: Number(mark), pos: coordinates(cell) }))
  }).sort((a, b) => a.order - b.order)

  expect(dots.map(({ order }) => order)).toEqual(dots.map((_, order) => order + 1))
  return dots.map(({ pos }) => pos)
}

async function tapAt(point: Point): Promise<void> {
  const frame = window.frameElement?.getBoundingClientRect()
  const x = (frame?.x ?? 0) + point.x
  const y = (frame?.y ?? 0) + point.y
  await cdp().send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
  await cdp().send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}

it('shows ordered intent and advances one tick by keyboard, mouse, and touch', async () => {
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
  const step = page.getByRole('button', { name: copy.actions.step })
  const stepButton = app.querySelector<HTMLButtonElement>('#step')!
  const stop = page.getByRole('button', { name: copy.actions.stop })
  const next = page.getByRole('button', { name: copy.actions.next })

  await expect.element(goal).toBeVisible()
  await expect.element(goal).toHaveTextContent('🏁')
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
    await expect.element(cookie).toHaveTextContent('🍪')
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
    expect(goal.query()).not.toBeNull()
    const second = stepWhileMoving()
    expect(editPath).toEqual([first, second, position()])
    await tapAt(center(stop.element()))
  } finally {
    await cdp().send('Emulation.setTouchEmulationEnabled', { enabled: false })
  }
  expect(position()).toEqual([0, 1])
  expect(cell(1, 0).textContent).toBe('🍪')

  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
  const editBounds = step.element().getBoundingClientRect().toJSON()
  await page.getByRole('button', { name: copy.actions.run }).click()
  expect(step.element().getBoundingClientRect().toJSON()).toEqual(editBounds)
  expect(renderedPath(app)).toEqual([[1, 1], [1, 0], [2, 0]])
  vi.advanceTimersByTime(tuning.tickMs)
  expect(renderedPath(app)).toEqual([[1, 0], [2, 0], [3, 0]])
  vi.advanceTimersByTime(tuning.tickMs - 1)
  expect(cookie.query()).not.toBeNull()
  vi.advanceTimersByTime(1)
  expect(position()).toEqual([1, 0])
  expect(goal.query()).not.toBeNull()

  await step.click()
  expect(position()).toEqual([2, 0])
  expect(step.element().getBoundingClientRect().toJSON()).toEqual(editBounds)
  vi.advanceTimersByTime(tuning.tickMs)
  expect(position()).toEqual([2, 0])
  await userEvent.keyboard('r')
  vi.runAllTimers()
  vi.useRealTimers()
  await next.click()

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
  await expect.element(page.getByRole('button', { name: copy.actions.edit })).toBeVisible()
})
