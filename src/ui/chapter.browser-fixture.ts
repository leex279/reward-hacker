import assert from 'node:assert/strict'
import type {} from '@vitest/browser-playwright'
import type { Page } from 'playwright'
import type { BrowserCommandContext } from 'vitest/node'
import copy from '../../config/copy.json' with { type: 'json' }
import type { Pos } from '../sim/model'

type ChapterLevel = { id: string; caption: string; solution: readonly Pos[] }

const viewport = { width: 320, height: 568 }

async function assertCaption(game: Page, { id, caption }: ChapterLevel) {
  const label = `${id} caption at ${viewport.width} × ${viewport.height}`
  const layout = await game.locator('#caption').evaluate((element) => {
    const text = document.createRange()
    text.selectNodeContents(element)
    const { left, top, right, bottom, width, height } = text.getBoundingClientRect()
    const lines = new Set(Array.from(text.getClientRects(), ({ top }) => top)).size
    const boardTop = document.getElementById('playfield')!.getBoundingClientRect().top

    // Hit testing accounts for clipping even when the text still has layout bounds.
    const style = element.getAttribute('style')
    element.style.setProperty('pointer-events', 'auto', 'important')
    const unclipped = [left + 0.5, right - 0.5].every((x) =>
      [top + 0.5, bottom - 0.5].every((y) => element.contains(document.elementFromPoint(x, y))),
    )
    if (style === null) element.removeAttribute('style')
    else element.setAttribute('style', style)

    return {
      text: element.textContent,
      lines,
      fits: left >= 0 && right <= innerWidth && top >= 0 && bottom <= Math.min(innerHeight, boardTop),
      unclipped,
      clip: { x: left, y: top, width, height },
    }
  })
  assert.equal(layout.text, caption, `${label} must match its level JSON`)
  assert.equal(layout.lines, 1, `${label} must span one line`)
  assert.ok(layout.fits, `${label} must fit above the board`)
  assert.ok(layout.unclipped, `${label} must be unclipped`)

  // Compare just the text area with the same layout and the text paint suppressed.
  const painted = await game.screenshot({ clip: layout.clip })
  const blank = await game.screenshot({
    clip: layout.clip,
    style: '#caption { -webkit-text-fill-color: transparent !important; text-shadow: none !important }',
  })
  assert.ok(!painted.equals(blank), `${label} must paint visible text`)
}

export async function playMobileChapter({ context, page }: BrowserCommandContext, chapter: readonly ChapterLevel[]) {
  const phone = await context.browser()!.newContext({ isMobile: true, hasTouch: true, viewport, reducedMotion: 'reduce' })
  try {
    const game = await phone.newPage()
    await game.goto(new URL('/index.html', page.url()).href)
    await game.locator('#playfield .board').waitFor({ timeout: 3000 })
    assert.deepEqual(await game.evaluate(() => [innerWidth, innerHeight]), [viewport.width, viewport.height])

    const tray = game.locator('#tray button')
    const run = game.getByRole('button', { name: copy.actions.run, exact: true })
    const next = game.locator('#next')
    const win = game.locator('#result').getByText(copy.outcomes.win, { exact: true })

    for (const [index, level] of chapter.entries()) {
      await assertCaption(game, level)
      for (const { x, y } of level.solution) {
        const cell = game.locator(`#playfield .cell[data-x="${x}"][data-y="${y}"]`)
        await tray.tap({ timeout: 3000 })
        await cell.tap({ timeout: 3000 })
        assert.equal(await cell.textContent(), '🍪', `${level.id} placement at (${x}, ${y})`)
      }
      await run.tap({ timeout: 3000 })
      await win.waitFor({ timeout: 8000 })
      if (index < chapter.length - 1) await next.tap({ timeout: 3000 })
    }

    assert.equal(await next.isVisible(), false, 'the finale ends the chapter')
  } finally {
    await phone.close()
  }
}

declare module 'vitest/browser' {
  interface BrowserCommands {
    playMobileChapter(chapter: readonly ChapterLevel[]): Promise<void>
  }
}
