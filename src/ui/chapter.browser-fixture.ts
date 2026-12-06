import assert from 'node:assert/strict'
import type {} from '@vitest/browser-playwright'
import type { JSHandle, Locator, Page } from 'playwright'
import type { BrowserCommandContext } from 'vitest/node'
import copy from '../../config/copy.json' with { type: 'json' }
import tuning from '../../config/tuning.json' with { type: 'json' }
import { readBoardLayout } from '../render/board.browser-fixture'
import type { Region } from '../render/sprite.browser-fixture'
import type { Placement } from '../sim/level'
import type { Pos } from '../sim/model'
import {
  assertLine, assertLineLayout, assertStarCondition, assertStarCount, assertStarCountPaint, hideTextPaint,
  modalSelector, playbackClock,
} from './progression.browser-fixture'

type ChapterLevel = { id: string; name: string; caption: string; bonusCaption: string; solution: readonly Placement[] }
type CampaignLevel = {
  id: string
  name: string
  bonusCaption: string
  title: string
  rule: string
  newRule: boolean
  cells: readonly { sprite: string; badge: string }[]
}
type CampaignChapter = { levels: readonly CampaignLevel[]; mark: string }
type Opener = ChapterLevel & Pick<CampaignLevel, 'title' | 'rule'>
type LaterLevels = {
  pathfinder: Opener
  maximizer: Opener
  longWayRound: ChapterLevel
  coinLoop: ChapterLevel
}
type RobotArt = { mark: string; skin: string }
type VersionMark = { name: string; url: string }
type ScreenshotPair = { before: string; after: string }

const viewport = { width: 320, height: 568 }
const campaignViewport = { width: 375, height: 812 }
const starsPerSavedLevel = 2

const squareAt = (game: Page, { x, y }: Pos) => game.locator(`#playfield .cell[data-x="${x}"][data-y="${y}"]`)

async function placeTiles(game: Page, id: string, placements: readonly Placement[]) {
  for (const placement of placements) {
    const { tile } = placement
    const cell = squareAt(game, placement)
    const trayTile = game.locator('#tray').getByRole('button', { name: copy.tiles[tile] })
    await trayTile.tap({ timeout: 3000 })
    await cell.tap({ timeout: 3000 })
    assert.match(await cell.getAttribute('aria-label') ?? '', new RegExp(`^${tile}\\b`, 'i'), `${id} placement`)
  }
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

async function observeDialogs(game: Page) {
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
  return async (label: string) => {
    assert.deepEqual(dialogs, [], `${label} must not open a native dialog`)
    assert.equal(await game.locator('html').getAttribute('data-observed-modal'), null, `${label} must not show a modal`)
  }
}

export async function playMobileChapter(
  { context, page }: BrowserCommandContext, chapter: readonly ChapterLevel[], stuckPlacements: readonly Placement[],
  art: RobotArt,
) {
  const expect = (await import('playwright/test')).expect.configure({ timeout: 2_000 })
  const phone = await context.browser()!.newContext({ isMobile: true, hasTouch: true, viewport, reducedMotion: 'reduce' })
  try {
    const game = await phone.newPage()
    const assertNoDialogs = await observeDialogs(game)
    await game.goto(new URL('/index.html', page.url()).href)
    await game.locator('#playfield .board').waitFor({ timeout: 3000 })
    assert.deepEqual(await game.evaluate(() => [innerWidth, innerHeight]), [viewport.width, viewport.height])

    const run = game.getByRole('button', { name: copy.actions.run, exact: true })
    const runStop = game.locator('#run').and(game.getByRole('button', { name: copy.actions.stop, exact: true }))
    const step = game.getByRole('button', { name: copy.actions.step, exact: true })
    const robot = '#playfield .robot'
    const next = game.locator('#next')
    const result = game.locator('#result')
    const win = result.getByText(copy.outcomes.win, { exact: true })
    const stars = result.locator('#stars-earned')
    const retry = result.getByRole('button', { name: copy.actions.edit, exact: true })

    for (const [index, level] of chapter.entries()) {
      if (index === 0) await assertRobot(game, art, `${level.id} fresh-save default skin`)
      const title = await assertLine(game, '#level-title', `${level.id} title`, '#robot-rule')
      assert.equal(title, `1-${index + 1} · ${level.name}`, `${level.id} title after navigation`)
      await assertLine(game, '#robot-rule', `${level.id} rule`)
      const caption = await assertLine(game, '#caption', `${level.id} caption`)
      assert.equal(caption, level.caption, `${level.id} caption must match its level JSON`)
      await assertBonus(game, level, 'Edit')
      const shiny = level.id === 'ch1-03'
      if (shiny) {
        await run.tap({ timeout: 3000 })
        await result.getByText(copy.outcomes.reward_hacked, { exact: true }).waitFor({ timeout: 8000 })
        await result.scrollIntoViewIfNeeded()
        await assertLine(game, '#result-levels', 'Shiny Levels on the failed result', null)
        await assertLine(game, '#edit', 'Shiny retry on the failed result', null)
        const bounds = await result.locator('#result-levels').boundingBox()
        assert.ok(bounds, 'Shiny Levels must have visible bounds')
        await game.touchscreen.tap(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2)
        const picker = game.locator('#levels')
        await picker.waitFor({ timeout: 3000 })
        await picker.getByRole('button', { name: /^Shiny\b/ }).tap({ timeout: 3000 })
      }
      await placeTiles(game, level.id, level.solution)
      const checkRun = level.id === 'ch1-04'
      if (!checkRun && index > 0 && level.bonusCaption !== '') {
        await step.tap({ timeout: 3000 })
        await game.locator('#stop').waitFor({ state: 'visible', timeout: 3000 })
        await assertBonus(game, level, 'Step')
      }
      const start = checkRun ? await game.locator(robot).evaluate((element) => getComputedStyle(element).transform) : undefined
      await run.tap({ timeout: 3000 })
      if (checkRun) {
        await runStop.waitFor({ state: 'visible', timeout: 3000 })
        await assertBonus(game, level, 'Run')
        await game.waitForFunction(({ robot, start }) => {
          const element = document.querySelector(robot)!
          return element.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
            getComputedStyle(element).transform !== start
        }, { robot, start }, { timeout: 3000 })
        await assertBonus(game, level, 'Run after first move')
        assert.ok(await runStop.isVisible(), `${level.id} must still offer Stop after the first move`)
      }
      await win.waitFor({ timeout: 8000 })
      await stars.waitFor({ timeout: 3000 })
      if (level.bonusCaption !== '') await assertBonus(game, level, 'solved result')
      if (shiny) {
        await expect(next).toBeFocused()
        await result.scrollIntoViewIfNeeded()
        await assertLine(game, '#explanation', 'Shiny win explanation', null)
        await expect(result.locator('#star-conditions')).toBeInViewport({ ratio: 1 })
        await expect(next).toBeInViewport({ ratio: 1 })
        await assertLine(game, '#edit', 'Shiny retry on the solved result', null)
        await retry.tap({ timeout: 3000 })
        await run.tap({ timeout: 3000 })
        await win.waitFor({ timeout: 8000 })
      }
      if (index < chapter.length - 1) await next.tap({ timeout: 3000 })
    }

    assert.equal(await next.isVisible(), false, 'the finale ends the chapter')
    const finale = chapter.at(-1)!
    assert.equal(await stars.textContent(), '★★☆', `${finale.id} canonical result`)
    await result.locator('#star-conditions').scrollIntoViewIfNeeded()
    await assertStarCondition(
      game, 2, copy.bonus.replace('{caption}', () => finale.bonusCaption), copy.starConditions.missed, '☆',
    )
    const missedBonus = '#star-conditions li:last-child > :nth-child(2)'
    await assertLine(game, missedBonus, `${finale.id} missed bonus`, null)
    await game.setViewportSize({ ...viewport, height: 667 })
    await assertLine(game, missedBonus, `${finale.id} missed bonus`, null)
    await assertBonus(game, finale, 'solved result')
    await expect(result.locator('#result-levels:focus')).toBeInViewport({ ratio: 1 })
    await game.setViewportSize(viewport)

    await retry.tap({ timeout: 3000 })
    await assertBonus(game, finale, 'Edit after two-star solve')
    for (const placement of finale.solution) {
      await squareAt(game, placement).tap({ timeout: 3000 })
    }
    await placeTiles(game, finale.id, stuckPlacements)
    await run.tap({ timeout: 3000 })
    await result.getByText(copy.outcomes.stuck, { exact: true }).waitFor({ timeout: 8000 })
    await assertBonus(game, finale, 'stuck result')
    await result.locator('#explanation').scrollIntoViewIfNeeded()
    await assertLine(game, '#explanation', 'Flag First stuck explanation', null)
    await retry.tap({ timeout: 3000 })
    await assertBonus(game, finale, 'retry Edit')
    await assertNoDialogs('playing the chapter')
  } finally {
    await phone.close()
  }
}

async function pixelChanges(game: Page, pairs: readonly ScreenshotPair[], regions?: readonly Region[]) {
  return game.evaluate(async ({ pairs, regions }) => {
    const fixture = '/src/render/sprite.browser-fixture.ts'
    const { changedScreenshotPixels } = await import(fixture) as typeof import('../render/sprite.browser-fixture')
    return Promise.all(pairs.map((pair) => changedScreenshotPixels({ ...pair, regions })))
  }, { pairs, regions })
}

async function assertSprites(game: Page, level: CampaignLevel) {
  const board = game.locator('#playfield .board')
  const cells = await board.evaluate((element) => {
    const board = element.getBoundingClientRect()
    // Sample cell interiors to avoid rounded corners and the edge of the thought bubble.
    const inset = 6
    return Array.from(element.querySelectorAll('.cell'), (cell) => {
      const { left, top, width, height } = cell.getBoundingClientRect()
      return {
        width, height,
        region: {
          x: Math.ceil(left - board.left) + inset, y: Math.ceil(top - board.top) + inset,
          width: Math.floor(width) - 2 * inset, height: Math.floor(height) - 2 * inset,
        },
      }
    })
  })
  assert.equal(cells.length, level.cells.length, level.id)
  for (const [index, { width, height }] of cells.entries()) {
    assert.ok(width >= 40 && height >= 40,
      `${level.id} cell ${index} must be at least 40 px (spec §7, ADR 0002), got ${width} × ${height}`)
  }
  const emoji = await game.evaluate(async () => {
    const fixture = '/src/render/sprite.browser-fixture.ts'
    const { boardEmoji, renderedBoardText } = await import(fixture) as typeof import('../render/sprite.browser-fixture')
    return (await renderedBoardText()).match(boardEmoji)?.[0]
  })
  assert.equal(emoji, undefined, `${level.id} contains an emoji`)

  const background = (url: string) => `{ background-image: ${url ? `url("${url}")` : 'none'} !important }`
  const references = level.cells.map(({ sprite, badge }, index) => {
    const cell = `.cell:nth-child(${index + 1})`
    return `${cell} ${background(sprite)} ${cell}::before ${background(badge)}`
  }).join('\n')
  const capture = async (style?: string) => (await board.screenshot({ scale: 'css', style })).toString('base64')
  const before = await capture()
  const reference = await capture(references)
  const blank = await capture('.cell, .cell::before { background-image: none !important }')
  const [different, painted] = await pixelChanges(game, [
    { before, after: reference }, { before, after: blank },
  ], cells.map(({ region }) => region))
  level.cells.forEach(({ sprite, badge }, index) => {
    const label = `${level.id} cell ${index}`
    const hasArt = sprite !== '' || badge !== ''
    assert.equal(different![index], 0, hasArt ? `${label} must paint the expected sprite artwork` : `${label} must leave floor blank`)
    if (hasArt) assert.ok(painted![index]! > 0, `${label} must paint its sprite`)
  })
}

async function assertRobot(
  game: Page, { mark, skin }: RobotArt, id: string, versions: readonly VersionMark[] = [], barReference?: string,
) {
  const robot = game.locator('.robot-icon')
  const capture = async (layers: string) => (await robot.screenshot({
    scale: 'css', style: `.robot-icon { background-image: ${layers} !important }`,
  })).toString('base64')
  const actual = (await robot.screenshot({ scale: 'css' })).toString('base64')
  const plate = `url("${mark}")`
  const body = `url("${skin}")`
  assert.ok(actual === await capture(`${plate}, ${body}`), `${id} must paint the expected skin and robot version`)
  const bodyOnly = await capture(`none, ${body}`)
  assert.ok(actual !== await capture(`${plate}, none`), `${id} must visibly paint its skin`)

  const marks: { name: string; screenshot: string }[] = []
  for (const { name, url } of versions) {
    marks.push({ name, screenshot: await capture(`url("${url}"), none`) })
  }
  const pairs = marks.flatMap((first, index) => marks.slice(index + 1).map((second) => ({
    before: first.screenshot, after: second.screenshot, label: `${id} ${first.name} vs ${second.name}`,
  })))
  const [markChanges, ...versionChanges] = await pixelChanges(game, [{ before: actual, after: bodyOnly }, ...pairs])
  const { cellArea, iconArea } = await robot.evaluate((icon) => {
    const cell = icon.closest('.board')!.querySelector('.cell')!.getBoundingClientRect()
    return { cellArea: cell.width * cell.height, iconArea: icon.clientWidth * icon.clientHeight }
  })
  // Flag First paints 169 pixels in a 41 × 41 cell. Greedy and Pathfinder differ by 140/3600 icon pixels.
  const markPixels = markChanges![0]!
  assert.ok(markPixels >= 0.05 * cellArea, `${id} version mark must paint a readable area (painted ${markPixels} px)`)
  for (const [index, { label }] of pairs.entries()) {
    assert.ok(versionChanges[index]![0]! >= 0.015 * iconArea, `${label} marks must differ visibly`)
  }
  if (barReference !== undefined) {
    const alternate = await capture(`url("${barReference}"), ${body}`)
    const bars = await game.evaluate(async ({ actual, alternate }) => {
      const fixture = '/src/render/sprite.browser-fixture.ts'
      const { decodeScreenshot, lightness } = await import(fixture) as typeof import('../render/sprite.browser-fixture')
      const [greedy, pathfinder] = await Promise.all([decodeScreenshot(actual), decodeScreenshot(alternate)])
      let pixels = 0
      for (let offset = 0; offset < greedy.data.length; offset += 4) {
        // The shifted bars expose the same plate at each other's bar positions.
        const ink = lightness(greedy.data, offset)
        const plate = Math.max(ink, lightness(pathfinder.data, offset))
        if (plate - ink >= 0.25) pixels += 1
      }
      return pixels
    }, { actual, alternate })
    // Both the bare plate and the sampled plate measured 10 bar pixels on Flag First.
    assert.ok(bars >= 6, `${id} version bars must be visible against the plate (painted ${bars} px)`)
  }
}

async function assertPageSurface(game: Page) {
  const floor = await game.locator('#playfield').getByRole('button', { name: /^floor at \d+, \d+$/ }).first().boundingBox()
  assert.ok(floor, 'Expected a visible empty floor cell')
  const screenshot = (await game.screenshot({ scale: 'css', style: hideTextPaint('#caption, #caption *') })).toString('base64')
  const { samples, captionLightness } = await game.evaluate(async ({ screenshot, floor }) => {
    const fixture = '/src/render/sprite.browser-fixture.ts'
    const { decodeScreenshot, lightness } = await import(fixture) as typeof import('../render/sprite.browser-fixture')
    const { width, height, data } = await decodeScreenshot(screenshot)
    const bounds = (selector: string) => document.querySelector(selector)!.getBoundingClientRect()
    const sample = (x: number, y: number) => lightness(data, (y * width + x) * 4)
    const text = document.createRange()
    text.selectNodeContents(document.getElementById('caption')!)
    const { left, top, right, bottom } = text.getBoundingClientRect()
    let captionLightness = 1
    for (let y = Math.ceil(top); y < Math.floor(bottom); y += 1) {
      for (let x = Math.ceil(left); x < Math.floor(right); x += 1) {
        captionLightness = Math.min(captionLightness, sample(x, y))
      }
    }
    const centre = Math.floor(width / 2)
    // Sample the body's padding and the exposed gaps near the instructions and controls.
    const samples = ([
      [2, 2], [width - 3, 2], [2, height - 3], [width - 3, height - 3],
      [centre, Math.floor((bounds('#bonus').bottom + bounds('#playfield').top) / 2)],
      [centre, Math.floor((bounds('#playfield').bottom + bounds('#play-actions').top) / 2)],
      [Math.floor(floor.x + floor.width / 2), Math.floor(floor.y + floor.height / 2)],
    ] as const).map(([x, y]) => ({ x, y, value: sample(x, y) }))
    return { samples, captionLightness }
  }, { screenshot, floor })
  const minimumLightness = 0.75
  for (const { x, y, value } of samples) assert.ok(value > minimumLightness, `shipped page surface at (${x}, ${y}) must be light`)
  assert.ok(captionLightness > minimumLightness, `shipped caption backdrop must be light (measured ${captionLightness.toFixed(3)})`)
}

async function inMobileCampaign(
  { context, page }: BrowserCommandContext, ids: readonly string[], play: (game: Page, app: URL) => Promise<void>,
) {
  const phone = await context.browser()!.newContext({
    isMobile: true, hasTouch: true, viewport: campaignViewport, reducedMotion: 'reduce', colorScheme: 'light',
  })
  try {
    const game = await phone.newPage()
    const stars = Object.fromEntries(ids.map((id) => [id, starsPerSavedLevel]))
    await game.addInitScript(({ stars, current }) => {
      localStorage.setItem('reward-hacker:save', JSON.stringify({
        version: 1, progress: { current }, stars, settings: {},
      }))
    }, { stars, current: ids[0]! })
    const app = new URL('/index.html', page.url())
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

export async function checkMobileCampaign(
  context: BrowserCommandContext, chapters: readonly CampaignChapter[], skin: string, versions: readonly VersionMark[],
) {
  await inMobileCampaign(context, chapters.flatMap(({ levels }) => levels.map(({ id }) => id)), async (game, app) => {
    await game.goto(app.href)
    assert.deepEqual(await game.evaluate(() => [innerWidth, innerHeight]), [campaignViewport.width, campaignViewport.height])
    assert.ok(await game.evaluate(() => matchMedia('(prefers-color-scheme: light)').matches), 'expected a light colour scheme')

    const ghost = game.locator('#skins').getByRole('button', { name: copy.skins.names.ghost, exact: true })
    await ghost.tap()
    await ghost.and(game.locator('[aria-pressed="true"]')).waitFor()
    const bonus = game.locator('#bonus')
    const first = chapters[0]!.levels[0]!
    const pathfinderMark = versions.find(({ name }) => name === 'pathfinder')!.url
    for (const { levels, mark } of chapters) {
      for (const [index, level] of levels.entries()) {
        await openLevel(game, level.name)
        await assertPhoneWidth(game, level.id)
        await assertSprites(game, level)
        if (level === first) await assertPageSurface(game)
        const barReference = level.id === 'ch1-08' ? pathfinderMark : undefined
        await assertRobot(game, { mark, skin }, level.id, index === 0 ? versions : [], barReference)
        const title = await assertLine(game, '#level-title', `${level.id} title`, '#robot-rule')
        assert.equal(title, level.title, `${level.id} title must match the campaign order`)
        await assertLine(game, '#star-count', `${level.id} star count`, '#robot-rule')
        await assertLineLayout(game, '.level-title-row', `${level.id} title row`, '#robot-rule')
        const rule = await assertLine(game, '#robot-rule', `${level.id} rule`)
        assert.equal(rule, level.newRule ? `${copy.newRule} ${level.rule}` : level.rule, `${level.id} rule text`)
        const words = (await bonus.innerText()).split(/\s+/).filter(Boolean)
        assert.ok(words.length <= 8, `${level.id} bonus must be at most 8 words including the label`)
        await assertBonus(game, level, 'Edit from Levels')
        await game.locator('#edit-levels').tap()
      }
    }

    await openLevel(game, 'Flag First')
    const board = game.locator('#playfield .board')
    const editWidth = (await board.boundingBox())!.width
    await game.locator('#step').tap()
    await game.locator('#result').waitFor({ state: 'visible' })
    assert.equal((await board.boundingBox())!.width, editWidth, 'Flag First board width on Result')
    const { cellBounds } = await board.evaluate(readBoardLayout)
    const smallestCell = Math.min(...cellBounds.map(({ width, height }) => Math.min(width, height)))
    assert.ok(smallestCell >= 40, `Flag First Result cells must be at least 40 px, got ${smallestCell} px`)
    await game.locator('#result-levels').tap()

    await game.setViewportSize(viewport)
    assert.deepEqual(await game.evaluate(() => [innerWidth, innerHeight]), [viewport.width, viewport.height])
    const laterBonusLevels = chapters.slice(1).flatMap(({ levels }) => levels)
      .filter(({ bonusCaption }) => bonusCaption !== '')
    for (const level of laterBonusLevels) {
      await openLevel(game, level.name)
      await assertBonus(game, level, 'Edit from Levels')
      await game.locator('#edit-levels').tap()
    }
  })
}

type PlaybackClock = JSHandle<ReturnType<typeof playbackClock>>

async function finishPlayback(clock: PlaybackClock) {
  await clock.evaluate((clock, limit) => {
    for (let tick = 0; tick <= limit && clock.scheduled() !== undefined; tick += 1) clock.advance()
  }, tuning.maxTicks)
}

async function openChapter(game: Page, level: Opener) {
  await openLevel(game, level.name)
  assert.equal(await assertLine(game, '#caption', `${level.id} caption`), level.caption)
  assert.equal(await assertLine(game, '#rule-text', `${level.id} rule on entry`), level.rule)
  await assertLine(game, '#new-rule', `${level.id} tag on opening`)
}

async function assertOpenerHeading(game: Page, level: Opener, state: string) {
  assert.equal(await assertLine(game, '#level-title', `${level.id} title ${state}`, '#robot-rule'), level.title)
  const label = `${level.id} rule ${state}`
  assert.equal(await assertLine(game, '#rule-text', label), level.rule, `${label} must match its chapter copy`)
}

async function checkOpenerRun(game: Page, level: Opener, clock: PlaybackClock, finished: Locator) {
  const tag = game.locator('#new-rule')
  assert.equal(await tag.isVisible(), false, `${level.id} New rule tag during Run`)
  await clock.evaluate((clock) => clock.advance(3))
  assert.equal(await game.locator('#run').innerText(), copy.actions.stop, `${level.id} automatic playback`)
  await assertPhoneWidth(game, `${level.id} playback`)
  await assertOpenerHeading(game, level, 'during Run')

  await finishPlayback(clock)
  await finished.waitFor({ timeout: 8000 })
  await assertPhoneWidth(game, `${level.id} result`)
  assert.equal(await tag.isVisible(), false, `${level.id} New rule tag on the result`)
  await assertOpenerHeading(game, level, 'on the result')
  await game.locator('#edit').tap()
  assert.equal(await tag.isVisible(), false, `${level.id} New rule tag after Edit`)
  await game.locator('#edit-levels').tap()
}

async function assertBonusClearance(game: Page, id: string) {
  const topRow = await game.locator('.thought-bubble').evaluate((bubble) => {
    const robot = bubble.closest('.robot')!.getBoundingClientRect()
    const board = bubble.closest('.board')!.getBoundingClientRect()
    return bubble.checkVisibility({ opacityProperty: true }) && Math.abs(robot.top - board.top) < 1
  })
  assert.ok(topRow, `${id} must have a target bubble on the top row`)

  const clip = await game.locator('#bonus').evaluate((element) => {
    const text = document.createRange()
    text.selectNodeContents(element)
    const { x, y, width, height } = text.getBoundingClientRect()
    return { x, y, width, height }
  })
  const noText = hideTextPaint('#bonus')
  const noBubble = '.thought-bubble { visibility: hidden !important }'
  const capture = async (style?: string) => (await game.screenshot({ clip, style })).toString('base64')
  const images = [await capture(), await capture(noText), await capture(noBubble), await capture(`${noBubble} ${noText}`)]
  const { visible, covered } = await game.evaluate(async (images) => {
    const fixture = '/src/render/sprite.browser-fixture.ts'
    const { decodeScreenshot } = await import(/* @vite-ignore */ fixture) as typeof import('../render/sprite.browser-fixture')
    const [painted, blank, clear, clearBlank] = await Promise.all(images.map(async (image) =>
      new Uint32Array((await decodeScreenshot(image)).data.buffer),
    ))
    let visible = 0
    let covered = 0
    // Sample only the ink the bonus would paint with the bubble hidden.
    clear!.forEach((pixel, index) => {
      if (pixel === clearBlank![index]) return
      visible += 1
      if (painted![index] === blank![index]) covered += 1
    })
    return { visible, covered }
  }, images)
  assert.ok(visible > 0 && covered === 0, `${id} bubble must leave all bonus text visible (${covered} of ${visible} pixels covered)`)
}

export async function playMobileRules(
  context: BrowserCommandContext, ids: readonly string[], levels: LaterLevels,
) {
  await inMobileCampaign(context, ids, async (game, app) => {
    const { pathfinder, maximizer, longWayRound, coinLoop } = levels
    const assertNoDialogs = await observeDialogs(game)
    await game.goto(app.href)
    const step = game.locator('#step')
    const result = game.locator('#result')
    // Saving a win can reflow the board and heading when the stars appear.
    const scored = result.locator('#stars-earned')

    await openLevel(game, longWayRound.name)
    const startingTotal = ids.length * starsPerSavedLevel
    await assertStarCount(game, startingTotal)
    await placeTiles(game, longWayRound.id, longWayRound.solution)
    for (let tick = 0; tick < 10; tick += 1) await step.tap()
    await assertStarCountPaint(game, startingTotal, 'Long Way Round star count during Step')
    await assertLineLayout(game, '.level-title-row', 'Long Way Round Step title row', '#robot-rule')
    await assertBonusClearance(game, longWayRound.id)
    await game.locator('#speed').tap()
    await game.locator('#run').tap()
    await scored.waitFor({ timeout: 8000 })
    const upgradedTotal = startingTotal + 1
    await assertStarCount(game, upgradedTotal)
    await assertLine(game, '#star-count', 'Long Way Round Result star count', '#robot-rule')
    await assertLineLayout(game, '.level-title-row', 'Long Way Round Result title row', '#robot-rule')
    await assertStarCountPaint(game, upgradedTotal, 'Long Way Round Result star count')
    const mute = await game.locator('#mute').boundingBox()
    assert.ok(
      mute !== null && mute.y >= 0 && mute.y + mute.height <= campaignViewport.height,
      'the solved screen must show all of Mute',
    )
    const height = await game.evaluate(() => document.documentElement.scrollHeight)
    assert.equal(height, campaignViewport.height, 'the solved screen must fit without scrolling')
    await game.locator('#result-levels').tap()

    const clock = await game.evaluateHandle(playbackClock, undefined)
    await openChapter(game, pathfinder)
    await step.tap()
    await assertLine(game, '#new-rule', `${pathfinder.id} tag after Step`)
    const bubbleOverControl = await game.locator('.thought-bubble:visible').evaluate((bubble) => {
      const { left, right, top, bottom } = bubble.getBoundingClientRect()
      return [...document.querySelectorAll('#play-actions button:not([hidden])')].some((button) => {
        const bounds = button.getBoundingClientRect()
        return left < bounds.right && right > bounds.left && top < bounds.bottom && bottom > bounds.top
      })
    })
    assert.equal(bubbleOverControl, false, 'the top-row target bubble leaves playback controls clear without a bonus')
    await game.locator('#stop').tap()
    await assertLine(game, '#new-rule', `${pathfinder.id} tag after Stop`)
    for (let tick = 0; tick < tuning.maxTicks && !(await result.isVisible()); tick += 1) await step.tap()
    await scored.waitFor({ timeout: 3000 })
    await assertLine(game, '#new-rule', `${pathfinder.id} tag on the Step-only result`)
    await game.locator('#edit').tap()
    await assertLine(game, '#new-rule', `${pathfinder.id} tag after Step-only Edit`)
    await game.locator('#run').tap()
    await checkOpenerRun(game, pathfinder, clock, scored)
    await openLevel(game, pathfinder.name)
    await assertLine(game, '#new-rule', `${pathfinder.id} tag on reopening`)
    await game.locator('#edit-levels').tap()

    await openChapter(game, maximizer)
    await game.keyboard.press('s')
    await game.locator('#stop').waitFor({ timeout: 3000 })
    await assertLine(game, '#new-rule', `${maximizer.id} tag after keyboard Step`)
    await game.keyboard.press('r')
    await checkOpenerRun(game, maximizer, clock, result)
    await assertNoDialogs('playing the chapter openers')

    await openLevel(game, coinLoop.name)
    assert.equal(await assertLine(game, '#caption', `${coinLoop.id} caption`), coinLoop.caption)
    await assertBonus(game, coinLoop, 'Edit')
    await placeTiles(game, coinLoop.id, coinLoop.solution)
    await game.locator('#run').tap()
    await clock.evaluate((clock) => clock.advance(3))
    assert.equal(await game.locator('#run').innerText(), copy.actions.stop, `${coinLoop.id} automatic playback`)
    await assertStarCountPaint(game, upgradedTotal, 'Coin Loop star count during Run')
    await assertLineLayout(game, '.level-title-row', 'Coin Loop Run title row', '#robot-rule')
    await assertBonus(game, coinLoop, 'later playback')
    await finishPlayback(clock)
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
    playMobileChapter(chapter: readonly ChapterLevel[], stuckPlacements: readonly Placement[], art: RobotArt): Promise<void>
    checkMobileCampaign(chapters: readonly CampaignChapter[], skin: string, versions: readonly VersionMark[]): Promise<void>
    playMobileRules(ids: readonly string[], levels: LaterLevels): Promise<void>
  }
}
