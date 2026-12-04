import assert from 'node:assert/strict'
import type {} from '@vitest/browser-playwright'
import type { Page } from 'playwright'
import type { BrowserCommandContext } from 'vitest/node'
import copy from '../../config/copy.json' with { type: 'json' }
import type { Placement } from '../sim/level'

type ChapterLevel = { id: string; name: string; caption: string; bonusCaption: string; solution: readonly Placement[] }
type CampaignLevel = {
  id: string
  name: string
  title: string
  rule: string
  newRule: boolean
  cells: readonly { sprite: string; badge: string }[]
}
type CampaignChapter = { levels: readonly CampaignLevel[]; mark: string }
type LaterLevels = {
  pathfinder: ChapterLevel
  maximizer: ChapterLevel
  longWayRound: ChapterLevel
  coinLoop: ChapterLevel
}

const viewport = { width: 320, height: 568 }
const campaignViewport = { width: 375, height: 812 }

async function placeTiles(game: Page, id: string, placements: readonly Placement[]) {
  for (const { tile, x, y } of placements) {
    const cell = game.locator(`#playfield .cell[data-x="${x}"][data-y="${y}"]`)
    const trayTile = game.locator('#tray').getByRole('button', { name: new RegExp(`^${tile},`) })
    await trayTile.tap({ timeout: 3000 })
    await cell.tap({ timeout: 3000 })
    assert.equal(await cell.getAttribute('aria-label'), `${tile} at ${x}, ${y}`, `${id} placement`)
  }
}

async function assertLine(game: Page, selector: string, name: string, above = '#playfield') {
  const layout = await game.locator(selector).evaluate((element, above) => {
    const text = document.createRange()
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
    const fragments: DOMRect[] = []
    for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
      text.selectNodeContents(node)
      fragments.push(...Array.from(text.getClientRects()).filter(({ width }) => width > 0))
    }
    // Text on the same row shares a vertical band even when the pill uses a smaller font.
    const first = fragments[0]
    const middle = first === undefined ? 0 : first.top + first.height / 2
    const oneLine = first !== undefined && fragments.every(({ top, bottom }) => top < middle && middle < bottom)

    text.selectNodeContents(element)
    const { left, top, right, bottom, width, height } = text.getBoundingClientRect()
    const nextTop = document.querySelector(above)!.getBoundingClientRect().top

    // Hit testing accounts for clipping even when the text still has layout bounds.
    const style = element.getAttribute('style')
    element.style.setProperty('pointer-events', 'auto', 'important')
    const unclipped = [left + 0.5, right - 0.5].every((x) =>
      [top + 0.5, bottom - 0.5].every((y) => element.contains(document.elementFromPoint(x, y))),
    )

    if (style === null) element.removeAttribute('style')
    else element.setAttribute('style', style)

    return {
      text: (element as HTMLElement).innerText.trim(),
      viewport: `${innerWidth} × ${innerHeight}`,
      oneLine,
      fits: left >= 0 && right <= innerWidth && top >= 0 && bottom <= Math.min(innerHeight, nextTop),
      unclipped,
      clip: { x: left, y: top, width, height },
    }
  }, above)
  const label = `${name} at ${layout.viewport}`
  assert.ok(layout.oneLine, `${label} must span one line`)
  assert.ok(layout.fits, `${label} must fit above ${above}`)
  assert.ok(layout.unclipped, `${label} must be unclipped`)

  // Compare just the text area with the same layout and the text paint suppressed.
  const painted = await game.screenshot({ clip: layout.clip })
  const blank = await game.screenshot({
    clip: layout.clip,
    style: `${selector} { -webkit-text-fill-color: transparent !important; text-shadow: none !important }`,
  })
  assert.ok(!painted.equals(blank), `${label} must paint visible text`)
  return layout.text
}

async function assertBonus(game: Page, level: ChapterLevel, state: string) {
  const label = `${level.id} ${state} bonus`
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
    const next = game.locator('#next')
    const result = game.locator('#result')
    const win = result.getByText(copy.outcomes.win, { exact: true })

    for (const [index, level] of chapter.entries()) {
      const title = await assertLine(game, '#level-title', `${level.id} title`, '#robot-rule')
      assert.equal(title, `1-${index + 1} · ${level.name}`, `${level.id} title after navigation`)
      await assertLine(game, '#robot-rule', `${level.id} rule`)
      const caption = await assertLine(game, '#caption', `${level.id} caption`)
      assert.equal(caption, level.caption, `${level.id} caption must match its level JSON`)
      if (level.bonusCaption !== '') {
        await assertBonus(game, level, 'Edit')
      } else {
        assert.equal(await game.locator('#bonus').isVisible(), false, `${level.id} must hide the bonus line`)
      }
      await placeTiles(game, level.id, level.solution)
      await run.tap({ timeout: 3000 })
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

async function inMobileCampaign(
  { context, page }: BrowserCommandContext, ids: readonly string[], play: (game: Page, app: URL) => Promise<void>,
) {
  const phone = await context.browser()!.newContext({
    isMobile: true, hasTouch: true, viewport: campaignViewport, reducedMotion: 'reduce',
  })
  try {
    const game = await phone.newPage()
    const stars = Object.fromEntries(ids.map((id) => [id, 2]))
    await game.addInitScript(({ stars, current }) => {
      localStorage.setItem('reward-hacker:save', JSON.stringify({
        version: 1, progress: { current }, stars, settings: {},
      }))
    }, { stars, current: ids[0]! })
    const app = new URL('/index.html', page.url())
    await game.goto(app.href)
    await play(game, app)
  } finally {
    await phone.close()
  }
}

async function openLevel(game: Page, name: string) {
  await game.locator('.level-entry').filter({ has: game.getByText(name, { exact: true }) }).tap()
}

async function assertPhoneWidth(game: Page, label: string) {
  const widths = await game.evaluate(() => [innerWidth, document.documentElement.scrollWidth])
  assert.deepEqual(widths, [campaignViewport.width, campaignViewport.width], `${label} must fit the phone width`)
}

export async function checkMobileCampaign(context: BrowserCommandContext, chapters: readonly CampaignChapter[], skin: string) {
  await inMobileCampaign(context, chapters.flatMap(({ levels }) => levels.map(({ id }) => id)), async (game) => {
    assert.equal(await game.evaluate(() => innerHeight), campaignViewport.height)

    const ghost = game.locator('#skins').getByRole('button', { name: 'Ghost', exact: true })
    await ghost.tap()
    await ghost.and(game.locator('[aria-pressed="true"]')).waitFor()
    const bonus = game.locator('#bonus')
    for (const { levels, mark } of chapters) {
      for (const [index, level] of levels.entries()) {
        await openLevel(game, level.name)
        await assertPhoneWidth(game, level.id)
        await assertSprites(game, level)
        if (index === 0) await assertRobot(game, mark, skin, level.id)
        const title = await assertLine(game, '#level-title', `${level.id} title`, '#robot-rule')
        assert.equal(title, level.title, `${level.id} title must match the campaign order`)
        const rule = await assertLine(game, '#robot-rule', `${level.id} rule`)
        assert.equal(rule, level.newRule ? `${copy.newRule} ${level.rule}` : level.rule, `${level.id} rule text`)
        const words = (await bonus.innerText()).split(/\s+/).filter(Boolean)
        assert.ok(words.length <= 8, `${level.id} bonus must be at most 8 words including the label`)
        await game.locator('#edit-levels').tap()
      }
    }
  })
}

async function checkOpenerRun(game: Page, level: ChapterLevel) {
  const tag = game.locator('#new-rule')
  assert.equal(await game.locator('#run').innerText(), copy.actions.stop, `${level.id} automatic playback`)
  assert.equal(await tag.isVisible(), false, `${level.id} New rule tag during Run`)
  await assertLine(game, '#robot-rule', `${level.id} rule during Run`)

  await game.locator('#result').waitFor({ timeout: 8000 })
  await assertPhoneWidth(game, `${level.id} result`)
  assert.equal(await tag.isVisible(), false, `${level.id} New rule tag on the result`)
  await assertLine(game, '#robot-rule', `${level.id} rule on the result`)
  await game.locator('#edit').tap()
  assert.equal(await tag.isVisible(), false, `${level.id} New rule tag after Edit`)
  await game.locator('#edit-levels').tap()
}

export async function playMobileRules(
  context: BrowserCommandContext, ids: readonly string[], levels: LaterLevels, cakeSprite: string,
) {
  await inMobileCampaign(context, ids, async (game, app) => {
    const { pathfinder, maximizer, longWayRound, coinLoop } = levels
    const dialogs: string[] = []
    game.on('dialog', async (dialog) => {
      dialogs.push(dialog.message())
      await dialog.dismiss()
    })

    await openLevel(game, pathfinder.name)
    const caption = await assertLine(game, '#caption', `${pathfinder.id} caption`)
    assert.equal(caption, pathfinder.caption)
    await assertLine(game, '#new-rule', `${pathfinder.id} tag on opening`)
    await game.locator('#step').tap()
    await assertLine(game, '#new-rule', `${pathfinder.id} tag after Step`)
    await game.locator('#stop').tap()
    await assertLine(game, '#new-rule', `${pathfinder.id} tag after Stop`)
    await game.locator('#run').tap()
    await checkOpenerRun(game, pathfinder)

    await openLevel(game, maximizer.name)
    await assertLine(game, '#new-rule', `${maximizer.id} tag on opening`)
    const cakeInTray = await game.locator('#tray .tray-tile .sprite')
      .evaluate((sprite) => getComputedStyle(sprite).backgroundImage)
    assert.ok(cakeInTray.includes(cakeSprite), 'the Bigger Bite tray must show cake')
    await placeTiles(game, maximizer.id, maximizer.solution)
    const placed = await game.locator('#playfield .cell.placed').evaluate((cell) => getComputedStyle(cell).backgroundImage)
    assert.ok(placed.includes(cakeSprite), 'Bigger Bite must show the placed cake')
    await game.keyboard.press('s')
    await game.locator('#stop').waitFor({ timeout: 3000 })
    await assertLine(game, '#new-rule', `${maximizer.id} tag after keyboard Step`)
    await game.keyboard.press('r')
    await checkOpenerRun(game, maximizer)
    assert.deepEqual(dialogs, [], 'playing the chapter openers must not open a native dialog')

    await openLevel(game, longWayRound.name)
    await placeTiles(game, longWayRound.id, longWayRound.solution)
    await game.locator('#speed').tap()
    await game.locator('#run').tap()
    await game.locator('#result').getByText(copy.outcomes.win, { exact: true }).waitFor({ timeout: 8000 })
    const mute = await game.locator('#mute').boundingBox()
    assert.ok(
      mute !== null && mute.y >= 0 && mute.y + mute.height <= campaignViewport.height,
      'the solved screen must show all of Mute',
    )
    const height = await game.evaluate(() => document.documentElement.scrollHeight)
    assert.equal(height, campaignViewport.height, 'the solved screen must fit without scrolling')
    await game.locator('#result-levels').tap()

    await openLevel(game, coinLoop.name)
    assert.equal(await assertLine(game, '#caption', `${coinLoop.id} caption`), coinLoop.caption)
    await assertBonus(game, coinLoop, 'Edit')
    await placeTiles(game, coinLoop.id, coinLoop.solution)
    await game.locator('#run').tap()
    assert.equal(await game.locator('#run').innerText(), copy.actions.stop, `${coinLoop.id} automatic playback`)
    await assertBonus(game, coinLoop, 'playback')
    await game.locator('#result-levels').tap()

    const sizes = await game.context().newCDPSession(game)
    await sizes.send('Page.setFontSizes', { fontSizes: { standard: 24 } })
    await openLevel(game, maximizer.name)
    assert.equal(await game.evaluate(() => getComputedStyle(document.documentElement).fontSize), '24px')
    await assertPhoneWidth(game, `${maximizer.id} with larger text`)
    assert.ok(await game.locator('#robot-rule').evaluate((line) => line.scrollWidth <= line.clientWidth), 'the rule must fit at 24px')

    const ruleCopy = {
      ...copy,
      chapters: {
        ch1: { ...copy.chapters.ch1, rule: 'Greedy takes the closest treat' },
        ch2: { ...copy.chapters.ch2, rule: 'Pathfinder compares reachable paths' },
        ch3: { ...copy.chapters.ch3, rule: 'Maximizer weighs points against distance' },
      },
    }
    await game.route((url) => url.origin === app.origin && url.pathname === '/config/copy.json', (route) => route.fulfill({
      contentType: 'text/javascript',
      body: `export default ${JSON.stringify(ruleCopy)}`,
    }))
    await game.reload()
    for (const [name, rule] of [
      ['Hello World', ruleCopy.chapters.ch1.rule],
      [pathfinder.name, ruleCopy.chapters.ch2.rule],
      [maximizer.name, ruleCopy.chapters.ch3.rule],
    ] as const) {
      await openLevel(game, name)
      assert.equal(await game.locator('#rule-text').innerText(), rule, `${name} must show its configured rule`)
      await game.locator('#edit-levels').tap()
    }
  })
}

declare module 'vitest/browser' {
  interface BrowserCommands {
    playMobileChapter(chapter: readonly ChapterLevel[], stuckPlacements: readonly Placement[], modalSelector: string): Promise<void>
    checkMobileCampaign(chapters: readonly CampaignChapter[], skin: string): Promise<void>
    playMobileRules(ids: readonly string[], levels: LaterLevels, cakeSprite: string): Promise<void>
  }
}
