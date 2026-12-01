import { expect, it, onTestFinished } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import copy from '../../config/copy.json'
import markup from '../../index.html?raw'

it('shows intent in Edit and refreshes it with each mouse or keyboard Step', async () => {
  const app = new DOMParser().parseFromString(markup, 'text/html').getElementById('app')!
  document.body.append(app)
  onTestFinished(() => app.remove())
  await import('./main')

  const path = () => Array.from(app.querySelectorAll<HTMLElement>('.cell.intent'), ({ dataset }) =>
    [Number(dataset.x), Number(dataset.y)],
  )
  const robot = () => app.querySelector<HTMLElement>('.robot')!
  const bubble = () => app.querySelector<HTMLElement>('.thought-bubble')!
  const goal = page.getByRole('img', { name: 'Robot target: goal' })
  const step = page.getByRole('button', { name: copy.actions.step })

  await expect.element(goal).toBeVisible()
  await expect.element(goal).toHaveTextContent('🏁')
  expect(path()).toEqual([[1, 1], [2, 1], [3, 1]])
  const dots = getComputedStyle(app.querySelector('.cell.intent')!, '::after')
  expect(dots.borderTopStyle).toBe('dotted')
  expect(parseFloat(dots.borderTopWidth)).toBeGreaterThan(0)
  expect(bubble().getBoundingClientRect().bottom)
    .toBeLessThan(robot().querySelector('.robot-icon')!.getBoundingClientRect().top)

  await step.click()
  expect(robot().style.transform).toBe('translate(0%, 100%)')
  await step.click()
  expect(robot().style.transform).toBe('translate(100%, 100%)')
  expect(path()).toEqual([[2, 1], [3, 1], [4, 1]])

  await userEvent.keyboard('{s>3/}')
  expect(robot().style.transform).toBe('translate(200%, 100%)')
  expect(path()).toEqual([[3, 1], [4, 1]])

  await userEvent.keyboard('{Enter>2/}')
  expect(robot().style.transform).toBe('translate(300%, 100%)')
  await step.click()
  expect(path()).toEqual([])
  await expect.element(goal).not.toBeInTheDocument()
  await step.click()
  await expect.element(step).not.toBeInTheDocument()
  await page.getByRole('button', { name: copy.actions.next }).click()

  await page.getByRole('button', { name: 'cookie, 1 remaining' }).click()
  await page.getByRole('button', { name: 'floor at 1, 0' }).click()
  const cookie = page.getByRole('img', { name: 'Robot target: cookie' })
  await expect.element(cookie).toBeVisible()
  await expect.element(cookie).toHaveTextContent('🍪')
  await step.click()
  await userEvent.keyboard('s')
  await expect.element(cookie).toBeVisible()
  await userEvent.keyboard('s')
  await expect.element(goal).toBeVisible()
})
