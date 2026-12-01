import { expect, it, onTestFinished } from 'vitest'
import { chapter1 } from '../sim/levels'

it('mounts the first level from index.html', async () => {
  const iframe = document.createElement('iframe')
  iframe.width = '375'
  iframe.height = '812'
  iframe.src = new URL('/index.html', location.origin).href
  document.body.append(iframe)
  onTestFinished(() => iframe.remove())

  const level = chapter1[0]
  await expect.poll(
    () => iframe.contentDocument?.querySelectorAll('#playfield .board .cell').length,
    { timeout: 5000 },
  ).toBe(level.cells.length)

  const page = iframe.contentDocument!
  const caption = page.querySelector('#caption')!
  const playfield = page.querySelector('#playfield')!
  const board = playfield.querySelector<HTMLElement>('.board')!
  const run = page.querySelector<HTMLButtonElement>('#run')!
  const tray = page.querySelector('#tray')!
  const visibility = { opacityProperty: true, visibilityProperty: true }

  expect(caption.textContent).toBe(level.caption)
  expect(caption.compareDocumentPosition(playfield) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(run.checkVisibility(visibility)).toBe(true)
  expect(run.tabIndex).toBe(0)
  expect(board.tabIndex).toBe(0)
  expect(page.querySelector(':is(#run, #edit, #next):disabled')).toBeNull()
  expect(tray.checkVisibility(visibility)).toBe(false)
})
