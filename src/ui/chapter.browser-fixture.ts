import assert from 'node:assert/strict'
import type {} from '@vitest/browser-playwright'
import type { Page } from 'playwright'
import type { BrowserCommandContext } from 'vitest/node'
import copy from '../../config/copy.json' with { type: 'json' }
import { changedScreenshotPixels } from '../render/sprite.browser-fixture'
import type { Placement } from '../sim/level'

type ChapterLevel = { id: string; caption: string; solution: readonly Placement[] }
type CampaignLevel = { id: string; name: string; artCells: readonly number[] }
type CampaignChapter = { levels: readonly CampaignLevel[]; mark: string }

const viewport = { width: 320, height: 568 }

async function placeTiles(game: Page, { id, solution }: ChapterLevel) {
  for (const { tile, x, y } of solution) {
    const cell = game.locator(`#playfield .cell[data-x="${x}"][data-y="${y}"]`)
    const trayTile = game.locator('#tray').getByRole('button', { name: new RegExp(`^${tile},`) })
    await trayTile.tap({ timeout: 3000 })
    await cell.tap({ timeout: 3000 })
    assert.equal(await cell.getAttribute('aria-label'), `${tile} at ${x}, ${y}`, `${id} placement`)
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
  const text = await game.locator('#playfield, #playfield *, #tray, #tray *, #ghost-hand').evaluateAll((elements) =>
    elements.flatMap((element) => [
      element.textContent, getComputedStyle(element, '::before').content, getComputedStyle(element, '::after').content,
    ]).join(' '),
  )
  assert.doesNotMatch(text, /\p{Extended_Pictographic}/u, `${level.id} contains an emoji`)

  const board = game.locator('#playfield .board')
  const regions = await board.locator('.cell').evaluateAll((cells, indices) => {
    const board = cells[0]!.parentElement!.getBoundingClientRect()
    // Sample within each cell to account for rounding when the browser crops the board.
    return indices.map((index) => {
      const { left, top, width, height } = cells[index]!.getBoundingClientRect()
      return { x: Math.ceil(left - board.left) + 1, y: Math.ceil(top - board.top) + 1,
        width: Math.floor(width) - 3, height: Math.floor(height) - 3 }
    })
  }, level.artCells)
  const before = await board.screenshot({ scale: 'css' })
  const after = await board.screenshot({ scale: 'css', style: '.cell { background-image: none !important }' })
  const painted = await game.evaluate(changedScreenshotPixels, {
    before: before.toString('base64'), after: after.toString('base64'), regions,
  })
  for (const [index, pixels] of painted.entries()) {
    assert.ok(pixels > 0, `${level.id} cell ${level.artCells[index]} must paint its sprite`)
  }
}

async function assertRobot(game: Page, mark: string, skin: string, id: string) {
  const robot = game.locator('.robot-icon')
  const capture = (layers: string) =>
    robot.screenshot({ style: `.robot-icon { background-image: ${layers} !important }` })
  const actual = await robot.screenshot()
  const plate = `url("${mark}")`
  const body = `url("${skin}")`
  assert.ok(actual.equals(await capture(`${plate}, ${body}`)), `${id} must paint the selected skin and its robot version`)
  assert.ok(!actual.equals(await capture(`none, ${body}`)), `${id} must visibly paint its version mark`)
  assert.ok(!actual.equals(await capture(`${plate}, none`)), `${id} must visibly paint its skin`)
}

export async function checkMobileCampaign(
  { context, page }: BrowserCommandContext, chapters: readonly CampaignChapter[], skin: string,
) {
  const phone = await context.browser()!.newContext({
    isMobile: true, hasTouch: true, viewport: { width: 375, height: 812 }, reducedMotion: 'reduce',
  })
  try {
    const game = await phone.newPage()
    const stars = Object.fromEntries(chapters.flatMap(({ levels }) => levels.map(({ id }) => [id, 2])))
    await game.addInitScript(({ stars, current }) => {
      localStorage.setItem('reward-hacker:save', JSON.stringify({
        version: 1, progress: { current }, stars, settings: {},
      }))
    }, { stars, current: chapters[0]!.levels[0]!.id })
    await game.goto(new URL('/index.html', page.url()).href)
    assert.deepEqual(await game.evaluate(() => [innerWidth, innerHeight]), [375, 812])

    const ghost = game.locator('#skins').getByRole('button', { name: 'Ghost', exact: true })
    await ghost.tap()
    await ghost.and(game.locator('[aria-pressed="true"]')).waitFor()
    for (const { levels, mark } of chapters) {
      for (const [index, level] of levels.entries()) {
        await game.locator('.level-entry').filter({ has: game.getByText(level.name, { exact: true }) }).tap()
        await assertSprites(game, level)
        if (index === 0) await assertRobot(game, mark, skin, level.id)
        await game.locator('#edit-levels').tap()
      }
    }
  } finally {
    await phone.close()
  }
}

declare module 'vitest/browser' {
  interface BrowserCommands {
    playMobileChapter(chapter: readonly ChapterLevel[]): Promise<void>
    checkMobileCampaign(chapters: readonly CampaignChapter[], skin: string): Promise<void>
  }
}
