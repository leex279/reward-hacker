import type {} from '@vitest/browser-playwright'
import { expect, it, onTestFinished, vi } from 'vitest'
import { cdp, page, userEvent } from 'vitest/browser'
import markup from '../../index.html?raw'
import { tuning } from '../sim/tuning'
import { copy } from './copy'

function coordinates(cell: HTMLElement): [number, number] {
  return [Number(cell.dataset.x), Number(cell.dataset.y)]
}

function renderedPath(app: HTMLElement) {
  const dots = Array.from(app.querySelectorAll<HTMLElement>('.cell.intent')).flatMap((cell) => {
    const style = getComputedStyle(cell, '::after')
    expect(style.content).not.toBe('none')
    expect(style.display).not.toBe('none')
    expect(style.visibility).toBe('visible')
    const marks = style.content.match(/[❶❷❸]/g) ?? []
    expect(marks.length).toBeGreaterThan(0)
    return marks.map((mark) => ({ order: '❶❷❸'.indexOf(mark), pos: coordinates(cell) }))
  }).sort((a, b) => a.order - b.order)

  expect(dots.map(({ order }) => order)).toEqual(dots.map((_, order) => order))
  return dots.map(({ pos }) => pos)
}

async function tap(element: Element): Promise<void> {
  const bounds = element.getBoundingClientRect()
  const frame = window.frameElement?.getBoundingClientRect()
  const x = (frame?.x ?? 0) + bounds.x + bounds.width / 2
  const y = (frame?.y ?? 0) + bounds.y + bounds.height / 2
  await cdp().send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
  await cdp().send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}

it('shows ordered intent and advances one tick by keyboard, mouse, and touch', async () => {
  const app = new DOMParser().parseFromString(markup, 'text/html').getElementById('app')!
  document.body.append(app)
  onTestFinished(() => {
    vi.useRealTimers()
    app.remove()
  })
  await import('./main')

  const robot = () => app.querySelector<HTMLElement>('.robot')!
  const position = () => {
    for (const move of robot().getAnimations()) move.finish()
    const { x, y, width, height } = robot().getBoundingClientRect()
    const cell = document.elementFromPoint(x + width / 2, y + height / 2)!.closest<HTMLElement>('.cell')!
    return coordinates(cell)
  }
  const cell = (x: number, y: number) => app.querySelector<HTMLElement>(`.cell[data-x="${x}"][data-y="${y}"]`)!
  const placeCookie = async (x: number, y: number) => {
    await page.getByRole('button', { name: /cookie.*1 remaining/i }).click()
    await userEvent.click(cell(x, y))
  }
  const goal = page.getByRole('img', { name: /\b(goal|flag)\b/i })
  const cookie = page.getByRole('img', { name: /\bcookie\b/i })
  const step = page.getByRole('button', { name: copy.actions.step })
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
  await step.click()
  expect(position()).toEqual([2, 1])
  await userEvent.keyboard('{s>3/}')
  expect(position()).toEqual([3, 1])

  const touchIds: number[] = []
  app.querySelector<HTMLButtonElement>('#step')!.addEventListener('pointerdown', (event) => {
    if (event.isTrusted && event.pointerType === 'touch') touchIds.push(event.pointerId)
  })
  await cdp().send('Emulation.setTouchEmulationEnabled', { enabled: true })
  try {
    await tap(step.element())
    expect(position()).toEqual([4, 1])
    expect(renderedPath(app)).toEqual([])
    await expect.element(goal).not.toBeInTheDocument()
    await expect.element(next).toBeVisible()
    await next.click()

    await placeCookie(1, 0)
    await expect.element(cookie).toBeVisible()
    await expect.element(cookie).toHaveTextContent('🍪')
    await tap(step.element())
    expect(position()).toEqual([1, 1])
    expect(touchIds).toEqual([2, 3])
    await step.click()
    expect(position()).toEqual([1, 0])
    await tap(stop.element())
  } finally {
    await cdp().send('Emulation.setTouchEmulationEnabled', { enabled: false })
  }
  expect(position()).toEqual([0, 1])
  expect(cell(1, 0).textContent).toBe('🍪')

  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
  await page.getByRole('button', { name: copy.actions.run }).click()
  vi.advanceTimersByTime(2 * tuning.tickMs - 1)
  expect(cookie.query()).not.toBeNull()
  vi.advanceTimersByTime(1)
  expect(position()).toEqual([1, 0])
  expect(goal.query()).not.toBeNull()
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
