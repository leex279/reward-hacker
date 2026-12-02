import { expect, it, onTestFinished } from 'vitest'
import { commands, page, userEvent } from 'vitest/browser'
import { chapter1 } from '../sim/levels'
import { copy } from './copy'

declare module 'vitest/browser' {
  interface BrowserCommands {
    tap(selector: string): Promise<void>
  }
}

it('boots the first level and plays it with keyboard and touch', async () => {
  const iframe = document.createElement('iframe')
  iframe.width = '375'
  iframe.height = '812'
  iframe.src = new URL('/index.html', location.origin).href
  document.body.append(iframe)
  onTestFinished(() => iframe.remove())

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

  const game = page.frameLocator(page.elementLocator(iframe))
  const stop = game.getByRole('button', { name: copy.actions.stop, exact: true })
  runButton.focus()
  await userEvent.keyboard(' ')
  expect(runButton.textContent).toBe(copy.actions.stop)
  expect(runButton.checkVisibility(visibility)).toBe(true)
  await commands.tap(stop.selector)
  expect(runButton.textContent).toBe(copy.actions.run)

  await game.getByRole('button', { name: copy.actions.run, exact: true }).click()
  const result = game.getByRole('region', { name: copy.outcomes.win, exact: true })
  const edit = result.getByRole('button', { name: copy.actions.edit })
  const next = result.getByRole('button', { name: copy.actions.next })
  await expect.element(result, { timeout: 5000 }).toBeVisible()
  await expect.element(edit).toBeVisible()
  await expect.element(edit).toBeEnabled()
  await expect.element(next).toBeVisible()
  await expect.element(next).toBeEnabled()
})
