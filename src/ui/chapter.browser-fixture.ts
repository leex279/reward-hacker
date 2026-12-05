import assert from 'node:assert/strict'
import type {} from '@vitest/browser-playwright'
import type { Page } from 'playwright'
import type { BrowserCommandContext } from 'vitest/node'
import copy from '../../config/copy.json' with { type: 'json' }
import type { Region } from '../render/sprite.browser-fixture'
import type { Placement } from '../sim/level'
import { assertLine, assertStarCondition, hideTextPaint } from './progression.browser-fixture'

type ChapterLevel = { id: string; caption: string; bonusCaption: string; solution: readonly Placement[] }
type CampaignLevel = {
  id: string
  name: string
  bonusCaption: string
  cells: readonly { sprite: string; badge: string }[]
}
type CampaignChapter = { levels: readonly CampaignLevel[]; mark: string }
type RobotArt = { mark: string; skin: string }
type VersionMark = { name: string; url: string }
type ScreenshotPair = { before: string; after: string }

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
  modalSelector: string, art: RobotArt,
) {
  const expect = (await import('playwright/test')).expect.configure({ timeout: 2_000 })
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
    const runStop = game.locator('#run').and(game.getByRole('button', { name: copy.actions.stop, exact: true }))
    const step = game.getByRole('button', { name: copy.actions.step, exact: true })
    const robot = '#playfield .robot'
    const next = game.locator('#next')
    const result = game.locator('#result')
    const win = result.getByText(copy.outcomes.win, { exact: true })

    for (const [index, level] of chapter.entries()) {
      if (index === 0) await assertRobot(game, art, `${level.id} fresh-save default skin`)
      const caption = await assertLine(game, '#caption', `${level.id} caption`)
      assert.equal(caption, level.caption, `${level.id} caption must match its level JSON`)
      await assertBonus(game, level, 'Edit')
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
      if (level.bonusCaption !== '') await assertBonus(game, level, 'solved result')
      if (level.id === 'ch1-03') {
        await assertLine(game, '#explanation', 'Shiny win explanation', 'result')
        await expect(result.locator('#star-conditions')).toBeInViewport({ ratio: 1 })
        await expect(result.locator('#next:focus')).toBeInViewport({ ratio: 1 })
      }
      if (index < chapter.length - 1) await next.tap({ timeout: 3000 })
    }

    assert.equal(await next.isVisible(), false, 'the finale ends the chapter')
    const finale = chapter.at(-1)!
    assert.equal(await result.locator('#stars-earned').textContent(), '★★☆', `${finale.id} canonical result`)
    await assertStarCondition(
      game, 2, copy.bonus.replace('{caption}', () => finale.bonusCaption), copy.starConditions.missed, '☆',
    )
    const missedBonus = '#star-conditions li:last-child > :nth-child(2)'
    await assertLine(game, missedBonus, `${finale.id} missed bonus`, 'result')
    await game.setViewportSize({ ...viewport, height: 667 })
    await assertLine(game, missedBonus, `${finale.id} missed bonus`, 'result')
    await assertBonus(game, finale, 'solved result')
    await expect(result.locator('#result-levels:focus')).toBeInViewport({ ratio: 1 })
    await game.setViewportSize(viewport)

    const edit = result.getByRole('button', { name: copy.actions.edit, exact: true })
    await edit.tap({ timeout: 3000 })
    await assertBonus(game, finale, 'Edit after two-star solve')
    for (const { tile, x, y } of finale.solution) {
      await game.locator('#playfield').getByRole('button', { name: `${tile} at ${x}, ${y}`, exact: true }).tap({ timeout: 3000 })
    }
    await placeTiles(game, finale.id, stuckPlacements)
    await run.tap({ timeout: 3000 })
    await result.getByText(copy.outcomes.stuck, { exact: true }).waitFor({ timeout: 8000 })
    await assertLine(game, '#explanation', 'Flag First stuck explanation', 'result')
    await assertBonus(game, finale, 'stuck result')
    await edit.tap({ timeout: 3000 })
    await assertBonus(game, finale, 'retry Edit')
    assert.deepEqual(dialogs, [], 'playing the chapter must not open a native dialog')
    assert.equal(await game.locator('html').getAttribute('data-observed-modal'), null, 'playing the chapter must not show a modal')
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
      [centre, Math.floor((bounds('.game-heading').bottom + bounds('#bonus').top) / 2)],
      [centre, Math.floor((bounds('#playfield').bottom + bounds('#play-actions').top) / 2)],
      [Math.floor(floor.x + floor.width / 2), Math.floor(floor.y + floor.height / 2)],
    ] as const).map(([x, y]) => ({ x, y, value: sample(x, y) }))
    return { samples, captionLightness }
  }, { screenshot, floor })
  const minimumLightness = 0.75
  for (const { x, y, value } of samples) assert.ok(value > minimumLightness, `shipped page surface at (${x}, ${y}) must be light`)
  assert.ok(captionLightness > minimumLightness, `shipped caption backdrop must be light (measured ${captionLightness.toFixed(3)})`)
}

export async function checkMobileCampaign(
  { context, page }: BrowserCommandContext, chapters: readonly CampaignChapter[], skin: string,
  versions: readonly VersionMark[],
) {
  const phone = await context.browser()!.newContext({
    isMobile: true, hasTouch: true, viewport: { width: 375, height: 812 }, reducedMotion: 'reduce', colorScheme: 'light',
  })
  try {
    const game = await phone.newPage()
    const first = chapters[0]!.levels[0]!
    const stars = Object.fromEntries(chapters.flatMap(({ levels }) => levels.map(({ id }) => [id, 2])))
    await game.addInitScript(({ stars, current }) => {
      localStorage.setItem('reward-hacker:save', JSON.stringify({
        version: 1, progress: { current }, stars, settings: {},
      }))
    }, { stars, current: first.id })
    await game.goto(new URL('/index.html', page.url()).href)
    assert.deepEqual(await game.evaluate(() => [innerWidth, innerHeight]), [375, 812])
    assert.ok(await game.evaluate(() => matchMedia('(prefers-color-scheme: light)').matches), 'expected a light colour scheme')

    const ghost = game.locator('#skins').getByRole('button', { name: 'Ghost', exact: true })
    await ghost.tap()
    await ghost.and(game.locator('[aria-pressed="true"]')).waitFor()
    const bonus = game.locator('#bonus')
    const pathfinderMark = versions.find(({ name }) => name === 'pathfinder')!.url
    const levelEntry = (name: string) => game.locator('.level-entry').filter({ has: game.getByText(name, { exact: true }) })
    for (const { levels, mark } of chapters) {
      for (const [index, level] of levels.entries()) {
        await levelEntry(level.name).tap()
        const words = (await bonus.innerText()).split(/\s+/).filter(Boolean)
        assert.ok(words.length <= 8, `${level.id} bonus must be at most 8 words including the label`)
        await assertBonus(game, level, 'Edit from Levels')
        await assertSprites(game, level)
        if (level === first) await assertPageSurface(game)
        const barReference = level.id === 'ch1-08' ? pathfinderMark : undefined
        await assertRobot(game, { mark, skin }, level.id, index === 0 ? versions : [], barReference)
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
    playMobileChapter(
      chapter: readonly ChapterLevel[], stuckPlacements: readonly Placement[], modalSelector: string, art: RobotArt,
    ): Promise<void>
    checkMobileCampaign(chapters: readonly CampaignChapter[], skin: string, versions: readonly VersionMark[]): Promise<void>
  }
}
