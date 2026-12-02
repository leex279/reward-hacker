import { expect, it, onTestFinished, vi } from 'vitest'
import { commands, page, userEvent } from 'vitest/browser'
import { chapter1 } from '../sim/levels'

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
  onTestFinished(() => {
    vi.useRealTimers()
    iframe.remove()
  })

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

  const robot = board.querySelector<HTMLElement>('.robot')!
  const gameWindow = iframe.contentWindow!
  const robotTransform = () => gameWindow.getComputedStyle(robot).transform
  const start = robotTransform()
  // Hold playback at the first move until Playwright taps.
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
  gameWindow.setInterval = window.setInterval.bind(window)
  gameWindow.clearInterval = window.clearInterval.bind(window)

  runButton.focus()
  await userEvent.keyboard(' ')
  vi.advanceTimersToNextTimer()
  await expect.poll(robotTransform).not.toBe(start)
  expect(runButton.checkVisibility(visibility)).toBe(true)
  const game = page.frameLocator(page.elementLocator(iframe))
  const stop = game.getByRole('button').and(page.elementLocator(runButton))
  await commands.tap(stop.selector)
  expect(robotTransform()).toBe(start)

  runButton.focus()
  await userEvent.keyboard(' ')
  vi.runAllTimers()
  const result = gameDocument.querySelector('#result')!
  expect(result.checkVisibility(visibility)).toBe(true)
  expect(result.querySelector('#outcome')?.textContent?.trim()).toBeTruthy()
  for (const selector of ['#edit', '#next']) {
    const button = result.querySelector(selector)!
    expect(button.checkVisibility(visibility), selector).toBe(true)
    expect(button.matches(':enabled'), selector).toBe(true)
  }
})
