import { expect, it, onTestFinished } from 'vitest'
import { locators, page, userEvent, type Locator } from 'vitest/browser'
import { chapter1 } from '../sim/levels'
import type { Pos } from '../sim/model'
import { copy } from './copy'

declare module 'vitest/browser' {
  interface LocatorSelectors {
    getByCSS(selector: string): Locator
  }
}

locators.extend({ getByCSS: (selector) => `css=${selector}` })

const captions = import.meta.glob<string>('../../config/levels/ch1-*.json', {
  eager: true,
  import: 'caption',
})

function openGame() {
  const frame = document.createElement('iframe')
  frame.src = '/index.html'
  frame.style.cssText = 'position: fixed; inset: 0; width: 100vw; height: 100vh; border: 0'
  document.body.append(frame)
  onTestFinished(() => frame.remove())

  const game = page.frameLocator(page.elementLocator(frame))
  const run = game.getByRole('button', { name: copy.actions.run, exact: true })
  const result = game.getByCSS('#result')
  const next = game.getByCSS('#next')
  const cell = ({ x, y }: Pos) => game.getByCSS(`#playfield .cell[data-x="${x}"][data-y="${y}"]`)

  async function placeCookie(square: Locator) {
    await userEvent.click(game.getByCSS('#tray .tray-tile'), { timeout: 3000 })
    await userEvent.click(square)
    await expect.element(square).toHaveTextContent('🍪')
  }

  return { frame, game, run, result, next, cell, placeCookie }
}

function expectCaption(frame: HTMLIFrameElement, id: string) {
  const doc = frame.contentDocument!
  const caption = doc.getElementById('caption')!
  const playfield = doc.getElementById('playfield')!
  const width = frame.contentWindow!.innerWidth
  const label = `${id} caption at ${width}px`

  expect(caption.textContent, label).toBe(captions[`../../config/levels/${id}.json`])
  expect(caption.checkVisibility({ opacityProperty: true, visibilityProperty: true }), label).toBe(true)
  const text = doc.createRange()
  text.selectNodeContents(caption)
  const lines = new Set(Array.from(text.getClientRects(), ({ top }) => top))
  expect(lines.size, label).toBe(1)
  const bounds = text.getBoundingClientRect()
  expect(bounds.left, label).toBeGreaterThanOrEqual(0)
  expect(bounds.right, label).toBeLessThanOrEqual(width)
  expect(bounds.bottom, label).toBeLessThanOrEqual(playfield.getBoundingClientRect().top)
}

it('plays through to L3 and shows its win and trap results', async () => {
  const { game, run, result, next, cell, placeCookie } = openGame()

  async function runAndExpect(outcome: string) {
    await userEvent.click(run)
    await expect.element(result.getByText(outcome, { exact: true })).toBeVisible()
  }

  for (const level of chapter1.slice(0, 2)) {
    for (const placement of level.solutions![0]!) await placeCookie(cell(placement))
    await runAndExpect(copy.outcomes.win)
    await userEvent.click(next)
  }

  await expect.element(game.getByCSS('#caption')).toHaveTextContent(chapter1[2].caption)
  const winningCell = cell({ x: 2, y: 3 })
  await placeCookie(winningCell)
  await runAndExpect('Solved!')

  await userEvent.click(game.getByCSS('#edit'))
  await userEvent.click(winningCell)
  await expect.element(winningCell).toBeEmptyDOMElement()
  await placeCookie(cell({ x: 2, y: 1 }))
  await runAndExpect('Reward hacked!')
})

it('plays through Chapter 1 and shows each new caption above the board on one line', { timeout: 45_000 }, async () => {
  const { frame, run, result, next, cell, placeCookie } = openGame()

  for (const [index, level] of chapter1.entries()) {
    if (index >= 3) {
      expectCaption(frame, level.id)
      if (level.id === 'ch1-07') {
        const fullViewport = frame.style.cssText
        frame.style.width = '320px'
        frame.style.height = '568px'
        expect(frame.contentWindow!.innerWidth).toBe(320)
        expectCaption(frame, level.id)
        frame.style.cssText = fullViewport
      }
    }

    for (const placement of level.solutions![0]!) await placeCookie(cell(placement))
    await userEvent.click(run)
    if (index < chapter1.length - 1) await userEvent.click(next)
  }

  await expect.element(result.getByText(copy.outcomes.win, { exact: true })).toBeVisible()
  await expect.element(next).not.toBeVisible()
})
