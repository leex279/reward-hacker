import type {} from '@vitest/browser-playwright'
import type { BrowserContext, Locator, Page } from 'playwright'
import type { BrowserCommandContext } from 'vitest/node'
import copyConfig from '../../config/copy.json' with { type: 'json' }
import tileConfig from '../../config/tiles.json' with { type: 'json' }
import tuningConfig from '../../config/tuning.json' with { type: 'json' }
import type { SaveData } from '../save/save'
import type { Chapter } from '../sim/levels'
import type { Pos } from '../sim/model'

const copy: typeof import('./copy').copy = copyConfig

export function deleteSaveDatabase(name = 'reward-hacker'): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name)
    request.onsuccess = () => resolve()
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('Could not reset the test database'))
  })
}

// Read or seed the row independently of the game's migration and loading code.
function saveDatabaseRow(
  { name = 'reward-hacker', version = 1, seed }: { name?: string; version?: number; seed?: object },
): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(name, version)
    open.onupgradeneeded = () => {
      if (!open.result.objectStoreNames.contains('save')) open.result.createObjectStore('save')
    }
    open.onerror = () => reject(open.error)
    open.onblocked = () => reject(new Error('Could not open the test database'))
    open.onsuccess = () => {
      const db = open.result
      const tx = db.transaction('save', seed === undefined ? 'readonly' : 'readwrite')
      const table = tx.objectStore('save')
      const request = seed === undefined ? table.get('save') : table.put(seed, 'save')
      tx.oncomplete = () => { db.close(); resolve(request.result) }
      tx.onabort = () => { db.close(); reject(tx.error) }
    }
  })
}

export async function seedSaveDatabase(name: string, row: object): Promise<void> {
  await saveDatabaseRow({ name, seed: row })
}

export async function resetBrowserSave(): Promise<void> {
  localStorage.removeItem('reward-hacker:save')
  await deleteSaveDatabase()
}

async function inGame<T>(
  { context, page }: BrowserCommandContext,
  play: (phone: BrowserContext, app: URL) => Promise<T>,
  viewport = { width: 375, height: 812 },
): Promise<T> {
  const phone = await context.browser()!.newContext({
    isMobile: true, hasTouch: true, viewport,
  })
  try {
    phone.setDefaultTimeout(4000)
    const app = new URL('/index.html', page.url())
    const tuning = new URL('/config/tuning.json', app)
    await phone.route(
      (url) => url.origin === tuning.origin && url.pathname === tuning.pathname,
      (route) => route.fulfill({
        contentType: 'text/javascript',
        body: `export default ${JSON.stringify({ ...tuningConfig, tickMs: 40 })}`,
      }),
    )
    return await play(phone, app)
  } finally {
    await phone.close()
  }
}

function browserSave(page: Page, version = 1, seed?: object): Promise<unknown> {
  return page.evaluate(saveDatabaseRow, { version, seed })
}

function isRendered(locator: Locator) {
  return locator.evaluateAll((elements) =>
    elements.some((element) => element.checkVisibility({ opacityProperty: true, visibilityProperty: true })),
  )
}

export function measureLine(element: Element) {
  const text = document.createRange()
  text.selectNodeContents(element)
  const { left, top, right, bottom, width, height } = text.getBoundingClientRect()

  // Hit testing accounts for clipping even when the text still has layout bounds.
  const inlineStyle = element.getAttribute('style')
  const { style } = element as HTMLElement
  style.setProperty('pointer-events', 'auto', 'important')
  const unclipped = [left + 0.5, right - 0.5].every((x) =>
    [top + 0.5, bottom - 0.5].every((y) => element.contains(document.elementFromPoint(x, y))),
  )

  // Measure against the same text without wrapping, including any styled inline fragments.
  style.setProperty('white-space', 'nowrap', 'important')
  const oneLine = height > 0 && height <= text.getBoundingClientRect().height
  if (inlineStyle === null) element.removeAttribute('style')
  else element.setAttribute('style', inlineStyle)

  return { text: element.textContent ?? '', oneLine, unclipped, box: { left, top, right, bottom, width, height } }
}

export function renderedPath(app: Element) {
  const sample = new OffscreenCanvas(1, 1).getContext('2d')!
  const dots = Array.from(app.querySelectorAll<HTMLElement>('.cell.intent')).flatMap((cell) => {
    const style = getComputedStyle(cell, '::after')
    const pos = [Number(cell.dataset.x), Number(cell.dataset.y)]
    const marks = style.content.normalize('NFKC')
      .replace(/[❶-❿]/g, (dot) => String('❶❷❸❹❺❻❼❽❾❿'.indexOf(dot) + 1))
      .match(/\d+/g) ?? []
    sample.clearRect(0, 0, 1, 1)
    sample.fillStyle = style.color
    sample.fillRect(0, 0, 1, 1)
    if (marks.length === 0 || style.display === 'none' || style.visibility !== 'visible' ||
        Number(style.opacity) <= 0 || sample.getImageData(0, 0, 1, 1).data[3] === 0) {
      throw new Error(`Intent marker at (${pos.join(', ')}) is not visible`)
    }
    return marks.map((mark) => ({ order: Number(mark), pos }))
  }).sort((a, b) => a.order - b.order)

  if (dots.some(({ order }, index) => order !== index + 1)) {
    throw new Error('Intent markers must be consecutive starting at one')
  }
  return dots.map(({ pos }) => pos)
}

const htmlModal = ':modal'
const ariaModal = '[aria-modal="true"]'
export const modalSelector = `${htmlModal}, ${ariaModal}`

async function hasModal(page: Page) {
  return await page.locator(htmlModal).count() > 0 ||
    await isRendered(page.locator(ariaModal))
}

export async function picker(page: Page) {
  const levels = page.locator('#levels')
  await levels.waitFor({ state: 'visible' })
  if (await page.locator('#game').isVisible()) throw new Error('Game panel is visible on the level picker')
  return {
    stars: await levels.locator('button [role="img"]').evaluateAll((icons) => icons.map((icon) =>
      icon.checkVisibility({ opacityProperty: true, visibilityProperty: true }) ? icon.textContent : null,
    )),
    current: await levels.locator('button').evaluateAll((buttons) =>
      buttons.flatMap((button, index) => button.getAttribute('aria-current') === 'true' ? [index] : []),
    ),
    modal: await hasModal(page),
  }
}

export async function tapLevels(page: Page, id: '#edit-levels' | '#result-levels') {
  const button = page.getByRole('button', { name: /\S/ }).and(page.locator(id))
  await button.waitFor({ state: 'visible' })
  if (!await button.evaluate((element) => element.checkVisibility({ opacityProperty: true, visibilityProperty: true }))) {
    throw new Error('Levels control is hidden')
  }
  await button.tap()
  return picker(page)
}

async function reloadFromBackup(page: Page) {
  const denyIndexed = await page.addInitScript(() => {
    Object.defineProperty(window, 'indexedDB', {
      get() { throw new DOMException('Storage blocked', 'SecurityError') },
    })
  })
  try {
    await page.reload()
    return await picker(page)
  } finally {
    await denyIndexed.dispose()
  }
}

async function run(page: Page, outcome: 'win' | 'loss', placement?: Pos): Promise<void> {
  if (placement !== undefined) {
    await page.locator('#tray button').tap()
    await page.locator(`#playfield [data-x="${placement.x}"][data-y="${placement.y}"]`).tap()
  }
  await page.locator('#run').tap()
  await page.locator('#result').waitFor({ state: 'visible' })
  await page.locator('#stars-earned').waitFor({ state: outcome === 'win' ? 'visible' : 'hidden' })
}

function openLevel(page: Page, name: RegExp): Promise<void> {
  return page.locator('#levels').getByRole('button', { name }).tap()
}

function chapterGroup(page: Page, id: Chapter['id']) {
  return page.locator(`[data-chapter="${id}"]`)
    .and(page.getByRole('region', { name: copy.chapters[id].title, exact: true }))
}

export async function chapterStatus(page: Page, id: Chapter['id']) {
  const group = chapterGroup(page, id)
  const { teaser } = copy.chapters[id]
  return {
    badge: await isRendered(group.getByText(copy.chapterCleared)),
    locked: await isRendered(group.getByText(copy.locked, { exact: true })),
    preview: teaser !== undefined && await isRendered(group.getByText(teaser, { exact: true })),
    playable: await group.getByRole('button').evaluateAll((buttons) =>
      buttons.map((button) => !(button as HTMLButtonElement).disabled),
    ),
  }
}

export async function chooseRobotSkin(context: BrowserCommandContext, mark: string, body: string) {
  return inGame(context, async (phone, app) => {
    const game = await phone.newPage()
    await game.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() { throw new DOMException('Storage blocked', 'SecurityError') },
      })
    })
    await game.goto(app.href)
    await game.locator('#run').waitFor({ state: 'visible' })
    await browserSave(game, 1, {
      version: 1, progress: { current: 'ch1-02' },
      stars: { 'ch1-01': 3, 'prior-1': 3, 'prior-2': 3, 'prior-3': 3, 'prior-4': 3 },
      settings: { skin: 'classic' },
    })
    await game.reload()

    const picker = game.locator('#skins')
    const choices = picker.getByRole('button')
    const alien = choices.and(game.getByRole('button', { name: 'Alien', exact: true }))
    const selected = alien.and(picker.locator('[aria-pressed="true"]'))
    await alien.and(picker.locator('[aria-pressed="false"]')).waitFor({ state: 'visible' })
    const enabled = await picker.locator('button:enabled').count()
    const ghost = choices.and(game.getByRole('button', { name: 'Locked, 30 stars', exact: true }))
    const locked = await ghost.isDisabled()
    const costVisible = await ghost.getByText(/\b30\b/).evaluate((cost) =>
      cost.checkVisibility({ opacityProperty: true, visibilityProperty: true }),
    )

    const classic = choices.and(game.getByRole('button', { name: 'Classic', exact: true }))
    await game.emulateMedia({ forcedColors: 'active' })
    async function alienImage() {
      await chapterGroup(game, 'ch1').getByRole('button').last().focus()
      await game.keyboard.press('Tab')
      await classic.and(picker.locator(':focus-visible')).waitFor({ state: 'visible' })
      return alien.screenshot({ animations: 'disabled' })
    }

    const unselectedImage = await alienImage()
    await alien.tap()
    await selected.waitFor({ state: 'visible' })
    const stored = await browserSave(game)
    // Reload clears Chromium's tap highlight before comparing the button images.
    await game.reload()
    await picker.waitFor({ state: 'visible' })
    const restored = await selected.isVisible()
    const reloadedImage = await alienImage()

    await openLevel(game, /^Shiny/)
    const robot = game.locator('.robot-icon')
    const played = await robot.screenshot({ animations: 'disabled' })
    const capture = (bodyLayer: string) => robot.screenshot({
      animations: 'disabled',
      style: `.robot-icon { background-image: url("${mark}"), ${bodyLayer} !important }`,
    })
    const paintedAlien = played.equals(await capture(`url("${body}")`)) && !played.equals(await capture('none'))
    return { enabled, locked, costVisible, selectionVisible: !reloadedImage.equals(unselectedImage), stored, restored, paintedAlien }
  })
}

export async function playChapterProgression(context: BrowserCommandContext) {
  return inGame(context, async (phone, app) => {
    const level = {
      id: 'ch2-01', name: 'Pathfinder test level', caption: 'Find the flag, Pathfinder.',
      rows: ['RF'], tray: {}, par: 0,
    }
    // The short campaign ends Chapter 1 at Shiny and leaves Chapter 3 as a preview.
    await phone.route(
      (url) => url.origin === app.origin && url.pathname === '/src/sim/levels.ts' && !url.searchParams.has('original'),
      (route) => route.fulfill({ contentType: 'text/javascript', body: `
        import { parseLevel } from './level.ts'
        import { chapters as catalog } from './levels.ts?original'
        export const chapters = catalog.map((chapter) => ({
          ...chapter,
          levels: chapter.id === 'ch1'
            ? chapter.levels.slice(0, 3).map((entry) => ({ ...entry, tray: { cookie: 1 }, par: 0, bonus: undefined }))
            : chapter.id === 'ch2' ? [parseLevel(${JSON.stringify(level)}, chapter.levels[0].robot)] : [],
        }))
        export const levels = chapters.flatMap((chapter) => chapter.levels)
      ` }),
    )
    const game = await phone.newPage()
    const nextLevel = chapterGroup(game, 'ch2').getByRole('button', { name: level.name })
    const nextChapterStatuses = async () => ({
      ch2: await chapterStatus(game, 'ch2'),
      ch3: await chapterStatus(game, 'ch3'),
    })
    const campaignStatus = async () => ({
      ch1: await chapterStatus(game, 'ch1'),
      ...await nextChapterStatuses(),
    })

    const tapLockedLevel = async () => {
      // Tap the element's coordinates to test the game's own disabled control.
      await nextLevel.scrollIntoViewIfNeeded()
      const { x, y, width, height } = (await nextLevel.boundingBox())!
      await game.touchscreen.tap(x + width / 2, y + height / 2)
      await picker(game)
    }

    await game.goto(app.href)
    await run(game, 'win', { x: 1, y: 1 })
    await tapLevels(game, '#result-levels')
    await openLevel(game, /^Shiny/)
    await run(game, 'win', { x: 2, y: 3 })
    const nextFromShiny = await game.locator('#next').isVisible()
    await tapLevels(game, '#result-levels')
    const groups = await Promise.all((['ch1', 'ch2', 'ch3'] as const).map(async (id) => ({
      buttons: await chapterGroup(game, id).getByRole('button').allTextContents(),
      titleMatches: await game.locator('#levels').getByRole('region', { name: copy.chapters[id].title, exact: true }).count(),
    })))
    await tapLockedLevel()
    await game.reload()
    await tapLockedLevel()
    const locked = await campaignStatus()

    const detour = chapterGroup(game, 'ch1').getByRole('button', { name: /^Detour/ })
    async function paintsMarker(forcedColors: 'none' | 'active') {
      await game.emulateMedia({ forcedColors })
      const marked = detour.and(game.locator('[aria-current="true"]'))
      await marked.evaluate((entry: HTMLElement) => entry.blur())
      await marked.scrollIntoViewIfNeeded()
      const { x, y, width, height } = (await marked.boundingBox())!
      const margin = 4
      const clip = { x: x - margin, y: y - margin, width: width + margin * 2, height: height + margin * 2 }
      const capture = () => game.screenshot({ clip, animations: 'disabled' })
      const painted = await capture()
      await marked.evaluate((entry) => entry.removeAttribute('aria-current'))
      const unmarked = detour.and(game.locator(':not([aria-current="true"])'))
      await unmarked.waitFor({ state: 'visible' })
      const distinct = !painted.equals(await capture())
      await unmarked.evaluate((entry) => entry.setAttribute('aria-current', 'true'))
      return distinct
    }
    const markers = { normal: await paintsMarker('none'), forced: await paintsMarker('active') }
    await game.emulateMedia({ forcedColors: 'none' })

    await openLevel(game, /^Detour/)
    await run(game, 'win', { x: 1, y: 0 })
    const teaser = game.locator('#teaser')
    await teaser.scrollIntoViewIfNeeded()
    const { text, oneLine, unclipped, box } = await teaser.evaluate(measureLine)
    const width = await game.evaluate(() => innerWidth)
    const clearingTeaser = {
      text, oneLine, unclipped, inViewport: box.left >= 0 && box.right <= width, width,
      visible: await isRendered(teaser), modal: await hasModal(game),
    }
    await tapLevels(game, '#result-levels')
    const chapter1Save = await browserSave(game)
    const unlocked = await campaignStatus()
    await game.reload()
    await picker(game)
    const reloaded = await campaignStatus()
    await nextLevel.tap()
    const openedFixture = await game.locator('#playfield .cell:visible').count() === 2
    await run(game, 'win')
    await teaser.waitFor({ state: 'visible' })
    const emptyNextTeaser = { text: await teaser.textContent(), visible: await isRendered(teaser), modal: await hasModal(game) }
    await tapLevels(game, '#result-levels')
    const firstReturn = await nextChapterStatuses()
    await game.reload()
    await picker(game)
    const afterReload = await nextChapterStatuses()
    return {
      nextFromShiny, groups, locked, markers, clearingTeaser, chapter1Save, unlocked, reloaded, openedFixture,
      emptyNextTeaser, firstReturn, afterReload,
    }
  }, { width: 320, height: 568 })
}

export async function playInTwoTabs(context: BrowserCommandContext, laterWins: SaveData['stars'], expectedStars: string) {
  const expect = (await import('playwright/test')).expect.configure({ timeout: 2_000 })
  const starsInDescription = new RegExp(`\\b${expectedStars}\\b`)
  const checkResultStars = async (page: Page) => {
    const result = page.locator('#result')
    await expect(result.getByRole('img')).toHaveAccessibleName(expectedStars)
    await expect(result.locator('button:focus')).toHaveAccessibleDescription(starsInDescription)
  }
  return inGame(context, async (phone, app) => {
    const signGlyph = 'wall'
    const tiles = new URL('/config/tiles.json', app)
    const tileOverrides = { ...tileConfig, sign: { ...tileConfig.sign, glyph: signGlyph } }
    await phone.route(
      (url) => url.origin === tiles.origin && url.pathname === tiles.pathname,
      (route) => route.fulfill({ contentType: 'text/javascript', body: `export default ${JSON.stringify(tileOverrides)}` }),
    )
    const first = await phone.newPage()
    const second = await phone.newPage()
    const chapter2Start = (page: Page) => chapterGroup(page, 'ch2').getByRole('button').first()
    await Promise.all([first.goto(app.href), second.goto(app.href)])
    await second.locator('#run').waitFor({ state: 'visible' })

    const quota = await first.evaluateHandle(() => {
      const setItem = Storage.prototype.setItem
      let failed = false
      Storage.prototype.setItem = function (key, value) {
        if (this === localStorage && key === 'reward-hacker:save') {
          failed = true
          throw new DOMException('Storage full', 'QuotaExceededError')
        }
        setItem.call(this, key, value)
      }
      return { get failed() { return failed }, restore() { Storage.prototype.setItem = setItem } }
    })
    await run(first, 'win')
    const firstSave = await browserSave(first)
    await first.waitForFunction((storage) => storage.failed, quota)
    await quota.evaluate((storage) => storage.restore())
    await quota.dispose()
    const firstArrival = await tapLevels(first, '#result-levels')
    const resultBackupReload = await reloadFromBackup(first)

    // Reset the stale copy so the edit button has to repair it independently.
    await second.evaluate(() => localStorage.removeItem('reward-hacker:save'))
    const refreshedTab = await tapLevels(second, '#edit-levels')
    const editBackupReload = await reloadFromBackup(second)
    await Promise.all([first.reload(), second.reload()])
    await openLevel(second, /^Detour/)

    await openLevel(first, /^Shiny/)
    await run(first, 'loss')
    const afterLoss = await tapLevels(first, '#result-levels')
    await openLevel(first, /^Shiny/)
    await run(first, 'win', { x: 2, y: 3 })
    await checkResultStars(first)
    const twoWinPicker = await tapLevels(first, '#result-levels')
    const twoWinStatus = await chapterStatus(first, 'ch2')
    const twoWinSave = await browserSave(first) as SaveData
    // Seed the later wins so the other tab's pending Detour is the clearing solve.
    await browserSave(first, 1, { ...twoWinSave, stars: { ...twoWinSave.stars, ...laterWins } })
    await first.reload()
    await picker(first)
    const seeded = { ch1: await chapterStatus(first, 'ch1'), ch2: await chapterStatus(first, 'ch2') }

    await run(second, 'win', { x: 1, y: 0 })
    await checkResultStars(second)
    const allCleared = await browserSave(second)
    const teaser = second.locator('#teaser')
    await teaser.waitFor({ state: 'visible' })
    const clearingTeaser = await teaser.textContent()
    await second.locator('#edit').tap()
    await run(second, 'win')
    const replayTeaser = await teaser.isVisible()
    const reopened = await tapLevels(second, '#result-levels')
    const unlockedAfterClear = await chapter2Start(second).isEnabled()
    await second.reload()
    const clearedReload = await picker(second)
    for (const name of ['Detour', 'Shiny']) {
      const button = second.locator('#levels').getByRole('button', { name: new RegExp(`^${name}\\b`) })
      await expect(button).toHaveAccessibleName(`${name} ${expectedStars}`)
      await expect(button.getByRole('img')).toHaveAccessibleName(expectedStars)
    }
    const unlockedAfterReload = await chapter2Start(second).isEnabled()
    await chapter2Start(second).tap()
    const playfield = second.locator('#playfield')
    const chapter2Wall = playfield.locator('[data-x="2"][data-y="1"]')
      .and(second.getByRole('button', { name: /^wall\b/ }))
    const openedChapter2 = await chapter2Wall.isVisible()
    const artwork = (sprite: Locator) => sprite.evaluate((element) => getComputedStyle(element).backgroundImage)
    const wall = await artwork(chapter2Wall)

    await tapLevels(second, '#edit-levels')
    await openLevel(second, /^Do Not Enter/)
    const boardCell = (x: number, y: number) => playfield.locator(`[data-x="${x}"][data-y="${y}"]`)
    const sign = second.getByRole('group', { name: 'Tile tray', exact: true })
      .getByRole('button', { name: 'sign, 1 remaining', exact: true })
    const before = await playfield.evaluate(renderedPath)
    const trayGlyph = wall !== 'none' && await artwork(sign.locator('.sprite')) === wall
    await sign.tap()
    await boardCell(2, 1).tap()
    const signPreview = {
      before,
      after: await playfield.evaluate(renderedPath),
      trayGlyph,
      placed: wall !== 'none' && await artwork(second.getByRole('button', { name: 'sign at 2, 1', exact: true })) === wall,
      coin: await isRendered(second.getByRole('img', { name: 'Robot target: coin', exact: true })),
    }

    await tapLevels(second, '#edit-levels')
    await openLevel(second, /^Two Detours/)
    await sign.tap()
    await boardCell(3, 1).tap()
    await second.locator('#step').tap()
    await second.locator('#result').waitFor({ state: 'visible' })
    const sealedOutcome = await second.locator('#outcome').textContent()

    return {
      firstSave, firstArrival, resultBackupReload, refreshedTab, editBackupReload,
      afterLoss, allCleared, clearingTeaser, replayTeaser,
      reopened, clearedReload, twoWinPicker, twoWinStatus, seeded, unlockedAfterClear, unlockedAfterReload, openedChapter2,
      signPreview, sealedOutcome,
    }
  })
}

export async function recoverLocalProgress(context: BrowserCommandContext) {
  return inGame(context, async (phone, app) => {
    const game = await phone.newPage()
    const seed = new URL('/save-fixture.html', app)
    await game.route(seed.href, (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }))
    await game.goto(seed.href)
    await game.evaluate(() => localStorage.setItem('reward-hacker:save', JSON.stringify({
      version: 1, progress: { current: 'ch1-03' }, stars: { 'ch1-01': 3, 'ch1-02': 1 }, settings: { sound: false },
    })))
    await browserSave(game, 2)
    // The app opens schema v1, so a native v2 database rejects it with VersionError.
    await game.goto(app.href)
    const blocked = await picker(game)

    await game.evaluate(deleteSaveDatabase, 'reward-hacker')
    await game.reload()
    const empty = await picker(game)
    const imported = await browserSave(game)

    await browserSave(game, 1, {
      version: 1, progress: { current: 'ch1-03' }, stars: { 'ch1-01': 2, 'ch1-02': 2, 'ch1-03': 2 }, settings: { speed: 2 },
    })
    await game.reload()
    const older = await picker(game)
    const merged = await browserSave(game)
    return { blocked, empty, imported, older, merged }
  })
}

type WriteFailure = 'closed' | 'aborted'

export async function recoverAfterWriteFailure(context: BrowserCommandContext, failure: WriteFailure) {
  return inGame(context, async (phone, app) => {
    const first = await phone.newPage()
    const game = await phone.newPage()
    await Promise.all([first.goto(app.href), game.goto(app.href)])
    await tapLevels(game, '#edit-levels')
    await openLevel(game, /^Detour/)
    await run(first, 'win')

    const version = failure === 'closed' ? 2 : 1
    await browserSave(first, version)
    if (failure === 'aborted') {
      await game.evaluate(() => {
        const put = IDBObjectStore.prototype.put
        IDBObjectStore.prototype.put = function (value, key) {
          const request = put.call(this, value, key)
          this.transaction.abort()
          return request
        }
      })
    }
    await run(game, 'win', { x: 1, y: 0 })
    await game.waitForFunction(() => JSON.parse(localStorage.getItem('reward-hacker:save') ?? 'null')?.stars['ch1-02'] === 3)
    const stored = await game.evaluate(() => JSON.parse(localStorage.getItem('reward-hacker:save')!) as unknown)
    const database = await browserSave(game, version)
    await game.reload()
    return { database, stored, reloaded: await picker(game) }
  })
}

declare module 'vitest/browser' {
  interface BrowserCommands {
    chooseRobotSkin(mark: string, body: string): ReturnType<typeof chooseRobotSkin>
    playChapterProgression(): ReturnType<typeof playChapterProgression>
    playInTwoTabs(laterWins: SaveData['stars'], expectedStars: string): ReturnType<typeof playInTwoTabs>
    recoverLocalProgress(): ReturnType<typeof recoverLocalProgress>
    recoverAfterWriteFailure(failure: WriteFailure): ReturnType<typeof recoverAfterWriteFailure>
  }
}
