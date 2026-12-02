import type {} from '@vitest/browser-playwright'
import { expect, it, onTestFinished, vi } from 'vitest'
import { cdp, userEvent } from 'vitest/browser'
import { chapter1 } from '../sim/levels'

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

  const robot = board.querySelector<HTMLElement>('.robot')!
  const gameWindow = iframe.contentWindow!
  const robotTransform = () => gameWindow.getComputedStyle(robot).transform
  const start = robotTransform()
  const setInterval = gameWindow.setInterval
  // Give the first tick its normal delay and hold playback there for the tap.
  gameWindow.setInterval = gameWindow.setTimeout

  runButton.focus()
  await userEvent.keyboard(' ')
  await expect.poll(robotTransform).not.toBe(start)
  expect(runButton.checkVisibility(visibility)).toBe(true)
  // Chromium takes touch coordinates in the top-level viewport.
  const { left, top, width, height } = runButton.getBoundingClientRect()
  const runner = window.frameElement!
  const gameFrame = iframe.getBoundingClientRect()
  const testerFrame = runner.getBoundingClientRect()
  const x = testerFrame.left + runner.clientLeft + gameFrame.left + iframe.clientLeft + left + width / 2
  const y = testerFrame.top + runner.clientTop + gameFrame.top + iframe.clientTop + top + height / 2
  const session = cdp()
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await expect.poll(robotTransform).toBe(start)

  gameWindow.setInterval = setInterval
  runButton.focus()
  await userEvent.keyboard(' ')
  const result = gameDocument.querySelector('#result')!
  await vi.waitFor(() => {
    expect(result.checkVisibility(visibility)).toBe(true)
    expect(result.querySelector('#outcome')?.textContent?.trim()).toBeTruthy()
    for (const selector of ['#edit', '#next']) {
      const button = result.querySelector(selector)!
      expect(button.checkVisibility(visibility), selector).toBe(true)
      expect(button.matches(':enabled'), selector).toBe(true)
    }
  }, { timeout: 5000 })
})
