import assert from 'node:assert/strict'
import type {} from '@vitest/browser-playwright'
import type { Page } from 'playwright'
import type { BrowserCommandContext } from 'vitest/node'
import copy from '../../config/copy.json' with { type: 'json' }
import type { Placement } from '../sim/level'

type ChapterLevel = { id: string; caption: string; solution: readonly Placement[] }
type CampaignLevel = ChapterLevel & { name: string; sprites: readonly string[] }

const viewport = { width: 320, height: 568 }

async function placeTiles(game: Page, { id, solution }: ChapterLevel) {
  for (const { tile, x, y } of solution) {
    const cell = game.locator(`#playfield .cell[data-x="${x}"][data-y="${y}"]`)
    const trayTile = game.locator('#tray').getByRole('button', { name: new RegExp(`^${tile},`) })
    await trayTile.tap({ timeout: 3000 })
    await cell.tap({ timeout: 3000 })
    assert.equal(await cell.getAttribute('data-sprite'), tile, `${id} placement at (${x}, ${y})`)
  }
}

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

    const run = game.getByRole('button', { name: copy.actions.run, exact: true })
    const next = game.locator('#next')
    const win = game.locator('#result').getByText(copy.outcomes.win, { exact: true })

    for (const [index, level] of chapter.entries()) {
      await assertCaption(game, level)
      await placeTiles(game, level)
      await run.tap({ timeout: 3000 })
      await win.waitFor({ timeout: 8000 })
      if (index < chapter.length - 1) await next.tap({ timeout: 3000 })
    }

    assert.equal(await next.isVisible(), false, 'the finale ends the chapter')
  } finally {
    await phone.close()
  }
}

async function assertSprites(game: Page, level: CampaignLevel) {
  const cells = await game.locator('#playfield .cell').evaluateAll((elements) => elements.map((cell) => ({
    sprite: cell.getAttribute('data-sprite') ?? '',
    painted: getComputedStyle(cell).backgroundImage.startsWith('url("data:image/svg+xml,'),
  })))
  assert.deepEqual(cells, level.sprites.map((sprite) => ({ sprite, painted: sprite !== '' })), level.id)

  const icons = await game.locator('.robot-icon, .thought-bubble:visible, #tray .sprite, #ghost-hand:visible')
    .evaluateAll((elements) => elements.map((icon) => ({
      sprite: icon.getAttribute('data-sprite'),
      painted: getComputedStyle(icon).backgroundImage.startsWith('url("data:image/svg+xml,'),
    })))
  assert.ok(icons.length > 0 && icons.every(({ sprite, painted }) => sprite && painted), `${level.id} icons`)

  const text = await game.locator('#playfield, #tray, .thought-bubble, #ghost-hand').allTextContents()
  assert.doesNotMatch(text.join(' '), /\p{Extended_Pictographic}/u, `${level.id} contains an emoji`)
}

export async function playMobileCampaign({ context, page }: BrowserCommandContext, chapters: readonly CampaignLevel[][]) {
  const phone = await context.browser()!.newContext({
    isMobile: true, hasTouch: true, viewport: { width: 375, height: 812 }, reducedMotion: 'reduce',
  })
  try {
    const game = await phone.newPage()
    await game.clock.install()
    await game.goto(new URL('/index.html', page.url()).href)
    await game.locator('#playfield .board').waitFor({ timeout: 3000 })
    assert.deepEqual(await game.evaluate(() => [innerWidth, innerHeight]), [375, 812])

    const next = game.locator('#next')
    const win = game.locator('#result').getByText(copy.outcomes.win, { exact: true })
    for (const [chapterIndex, chapter] of chapters.entries()) {
      if (chapterIndex > 0) {
        await game.locator('#result-levels').tap()
        await game.locator('.level-entry').filter({ hasText: chapter[0]!.name }).tap()
      }
      for (const [index, level] of chapter.entries()) {
        assert.equal(await game.locator('#caption').textContent(), level.caption, level.id)
        await placeTiles(game, level)
        await assertSprites(game, level)
        await game.locator('#run').tap()
        await game.clock.runFor(15_000)
        await win.waitFor({ timeout: 3000 })
        if (index < chapter.length - 1) await next.tap()
      }
    }
  } finally {
    await phone.close()
  }
}

declare module 'vitest/browser' {
  interface BrowserCommands {
    playMobileChapter(chapter: readonly ChapterLevel[]): Promise<void>
    playMobileCampaign(chapters: readonly CampaignLevel[][]): Promise<void>
  }
}
