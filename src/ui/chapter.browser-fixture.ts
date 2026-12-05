import assert from 'node:assert/strict'
import type {} from '@vitest/browser-playwright'
import type { Page } from 'playwright'
import type { BrowserCommandContext } from 'vitest/node'
import copy from '../../config/copy.json' with { type: 'json' }
import type { Placement } from '../sim/level'
import { paintsText } from './progression.browser-fixture'

type ChapterLevel = { id: string; caption: string; bonusCaption: string; solution: readonly Placement[] }
type CampaignLevel = {
  id: string
  name: string
  bonusCaption: string
  cells: readonly { sprite: string; badge: string }[]
}
type CampaignChapter = { levels: readonly CampaignLevel[]; mark: string }

const viewport = { width: 320, height: 568 }

async function placeTiles(game: Page, id: string, placements: readonly Placement[]) {
  for (const { tile, x, y } of placements) {
    const cell = game.locator(`#playfield .cell[data-x="${x}"][data-y="${y}"]`)
    const trayTile = game.locator('#tray').getByRole('button', { name: new RegExp(`^${tile},`) })
    await trayTile.tap({ timeout: 3000 })
    await cell.tap({ timeout: 3000 })
    assert.equal(await cell.getAttribute('aria-label'), `${tile} at ${x}, ${y}`, `${id} placement`)
  }
}

async function assertLine(game: Page, selector: string, name: string) {
  const layout = await game.locator(selector).evaluate((element) => {
    const text = document.createRange()
    text.selectNodeContents(element)
    const { left, top, right, bottom, width, height } = text.getBoundingClientRect()
    const boardTop = document.getElementById('playfield')!.getBoundingClientRect().top

    // Hit testing accounts for clipping even when the text still has layout bounds.
    const style = element.getAttribute('style')
    element.style.setProperty('pointer-events', 'auto', 'important')
    const unclipped = [left + 0.5, right - 0.5].every((x) =>
      [top + 0.5, bottom - 0.5].every((y) => element.contains(document.elementFromPoint(x, y))),
    )

    // Measure against the same text without wrapping, including any styled inline fragments.
    element.style.setProperty('white-space', 'nowrap', 'important')
    const oneLine = height > 0 && height <= text.getBoundingClientRect().height
    if (style === null) element.removeAttribute('style')
    else element.setAttribute('style', style)

    return {
      text: element.textContent ?? '',
      viewport: `${innerWidth} × ${innerHeight}`,
      oneLine,
      fits: left >= 0 && right <= innerWidth && top >= 0 && bottom <= Math.min(innerHeight, boardTop),
      unclipped,
      clip: { x: left, y: top, width, height },
    }
  })
  const label = `${name} at ${layout.viewport}`
  assert.ok(layout.oneLine, `${label} must span one line`)
  assert.ok(layout.fits, `${label} must fit above the board`)
  assert.ok(layout.unclipped, `${label} must be unclipped`)

  assert.ok(await paintsText(selector, (style) => game.screenshot({ clip: layout.clip, style })),
    `${label} must paint visible text`)
  return layout.text
}

async function assertBonus(game: Page, level: Pick<ChapterLevel, 'id' | 'bonusCaption'>, state: string) {
  const label = `${level.id} ${state} bonus`
  if (level.bonusCaption === '') {
    assert.equal(await game.locator('#bonus').isVisible(), false, `${label} must be hidden`)
    return
  }
  const text = await assertLine(game, '#bonus', label)
  assert.ok(text.includes(level.bonusCaption), `${label} must include the authored caption ${JSON.stringify(level.bonusCaption)}`)
}

export async function playMobileChapter(
  { context, page }: BrowserCommandContext, chapter: readonly ChapterLevel[], stuckPlacements: readonly Placement[],
  modalSelector: string,
) {
  const phone = await context.browser()!.newContext({ isMobile: true, hasTouch: true, viewport, reducedMotion: 'reduce' })
  try {
    const game = await phone.newPage()
    const dialogs: string[] = []
    game.on('dialog', async (dialog) => {
      dialogs.push(dialog.message())
      await dialog.dismiss()
    })
    await game.addInitScript((selector) => {
      // Remember the first visible modal even if playback removes it before the result.
      function recordVisibleModal() {
        const modal = Array.from(document.querySelectorAll(selector)).find((element) =>
          element.checkVisibility({ opacityProperty: true, visibilityProperty: true }),
        )
        if (modal === undefined) requestAnimationFrame(recordVisibleModal)
        else document.documentElement.dataset.observedModal = modal.getAttribute('role') ?? modal.localName
      }
      requestAnimationFrame(recordVisibleModal)
    }, modalSelector)
    await game.goto(new URL('/index.html', page.url()).href)
    await game.locator('#playfield .board').waitFor({ timeout: 3000 })
    assert.deepEqual(await game.evaluate(() => [innerWidth, innerHeight]), [viewport.width, viewport.height])

    const run = game.getByRole('button', { name: copy.actions.run, exact: true })
    const step = game.getByRole('button', { name: copy.actions.step, exact: true })
    const next = game.locator('#next')
    const result = game.locator('#result')
    const win = result.getByText(copy.outcomes.win, { exact: true })

    for (const [index, level] of chapter.entries()) {
      const caption = await assertLine(game, '#caption', `${level.id} caption`)
      assert.equal(caption, level.caption, `${level.id} caption must match its level JSON`)
      await assertBonus(game, level, 'Edit')
      await placeTiles(game, level.id, level.solution)
      if (index > 0 && level.bonusCaption !== '') {
        await step.tap({ timeout: 3000 })
        await game.locator('#stop').waitFor({ state: 'visible', timeout: 3000 })
        await assertBonus(game, level, 'Step')
      }
      await run.tap({ timeout: 3000 })
      if (level.id === 'ch1-04') {
        await game.getByRole('button', { name: copy.actions.stop, exact: true }).and(game.locator('#run'))
          .waitFor({ state: 'visible', timeout: 3000 })
        await assertBonus(game, level, 'Run')
      }
      await win.waitFor({ timeout: 8000 })
      if (level.bonusCaption !== '') await assertBonus(game, level, 'solved result')
      if (index < chapter.length - 1) await next.tap({ timeout: 3000 })
    }

    assert.equal(await next.isVisible(), false, 'the finale ends the chapter')
    const finale = chapter.at(-1)!
    assert.equal(await result.locator('#stars-earned').textContent(), '★★☆', `${finale.id} canonical result`)

    const edit = result.getByRole('button', { name: copy.actions.edit, exact: true })
    await edit.tap({ timeout: 3000 })
    await assertBonus(game, finale, 'Edit after two-star solve')
    for (const { tile, x, y } of finale.solution) {
      await game.locator('#playfield').getByRole('button', { name: `${tile} at ${x}, ${y}`, exact: true }).tap({ timeout: 3000 })
    }
    await placeTiles(game, finale.id, stuckPlacements)
    await run.tap({ timeout: 3000 })
    await result.getByText(copy.outcomes.stuck, { exact: true }).waitFor({ timeout: 8000 })
    await assertBonus(game, finale, 'stuck result')
    await edit.tap({ timeout: 3000 })
    await assertBonus(game, finale, 'retry Edit')
    assert.deepEqual(dialogs, [], 'playing the chapter must not open a native dialog')
    assert.equal(await game.locator('html').getAttribute('data-observed-modal'), null, 'playing the chapter must not show a modal')
  } finally {
    await phone.close()
  }
}

async function assertSprites(game: Page, level: CampaignLevel) {
  const board = game.locator('#playfield .board')
  const regions = await board.locator('.cell').evaluateAll((cells) => {
    const board = cells[0]!.parentElement!.getBoundingClientRect()
    // Sample within each cell to account for rounding when the browser crops the board.
    return cells.map((cell) => {
      const { left, top, width, height } = cell.getBoundingClientRect()
      return { x: Math.ceil(left - board.left) + 1, y: Math.ceil(top - board.top) + 1,
        width: Math.floor(width) - 3, height: Math.floor(height) - 3 }
    })
  })
  const background = (url: string) => `{ background-image: ${url ? `url("${url}")` : 'none'} !important }`
  const references = level.cells.map(({ sprite, badge }, index) => {
    const cell = `.cell:nth-child(${index + 1})`
    return `${cell} ${background(sprite)} ${cell}::before ${background(badge)}`
  }).join('\n')
  const capture = async (style?: string) => (await board.screenshot({ scale: 'css', style })).toString('base64')
  const before = await capture()
  const reference = await capture(references)
  const blank = await capture('.cell, .cell::before { background-image: none !important }')
  const { emoji, different, painted } = await game.evaluate(async ({ before, reference, blank, regions }) => {
    const fixture = '/src/render/sprite.browser-fixture.ts'
    const { changedScreenshotPixels, boardEmoji, renderedBoardText } =
      await import(fixture) as typeof import('../render/sprite.browser-fixture')
    return {
      emoji: renderedBoardText().match(boardEmoji)?.[0],
      different: await changedScreenshotPixels({ before, after: reference, regions }),
      painted: await changedScreenshotPixels({ before, after: blank, regions }),
    }
  }, { before, reference, blank, regions })
  assert.equal(emoji, undefined, `${level.id} contains an emoji`)
  assert.equal(regions.length, level.cells.length, level.id)
  level.cells.forEach(({ sprite, badge }, index) => {
    if (!sprite && !badge) return
    assert.equal(different[index], 0, `${level.id} cell ${index} must paint the expected sprite artwork`)
    assert.ok(painted[index]! > 0, `${level.id} cell ${index} must paint its sprite`)
  })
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
    const bonus = game.locator('#bonus')
    const levelEntry = (name: string) => game.locator('.level-entry').filter({ has: game.getByText(name, { exact: true }) })
    for (const { levels, mark } of chapters) {
      for (const [index, level] of levels.entries()) {
        await levelEntry(level.name).tap()
        const words = (await bonus.innerText()).split(/\s+/).filter(Boolean)
        assert.ok(words.length <= 8, `${level.id} bonus must be at most 8 words including the label`)
        await assertBonus(game, level, 'Edit from Levels')
        await assertSprites(game, level)
        if (index === 0) await assertRobot(game, mark, skin, level.id)
        await game.locator('#edit-levels').tap()
      }
    }

    await game.setViewportSize(viewport)
    assert.deepEqual(await game.evaluate(() => [innerWidth, innerHeight]), [viewport.width, viewport.height])
    const laterBonusLevels = chapters.slice(1).flatMap(({ levels }) => levels)
      .filter(({ bonusCaption }) => bonusCaption !== '')
    for (const level of laterBonusLevels) {
      await levelEntry(level.name).tap()
      await assertBonus(game, level, 'Edit from Levels')
      await game.locator('#edit-levels').tap()
    }
  } finally {
    await phone.close()
  }
}

declare module 'vitest/browser' {
  interface BrowserCommands {
    playMobileChapter(chapter: readonly ChapterLevel[], stuckPlacements: readonly Placement[], modalSelector: string): Promise<void>
    checkMobileCampaign(chapters: readonly CampaignChapter[], skin: string): Promise<void>
  }
}
