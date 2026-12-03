import type {} from '@vitest/browser-playwright'
import type { BrowserContext, Page } from 'playwright'
import type { BrowserCommandContext } from 'vitest/node'
import tuningConfig from '../../config/tuning.json' with { type: 'json' }
import type { Pos } from '../sim/model'

export function deleteSaveDatabase(name = 'reward-hacker'): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name)
    request.onsuccess = () => resolve()
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('Could not reset the test database'))
  })
}

export async function resetBrowserSave(): Promise<void> {
  localStorage.removeItem('reward-hacker:save')
  await deleteSaveDatabase()
}

async function inGame<T>(
  { context, page }: BrowserCommandContext,
  play: (phone: BrowserContext, app: URL) => Promise<T>,
): Promise<T> {
  const phone = await context.browser()!.newContext({
    isMobile: true, hasTouch: true, viewport: { width: 375, height: 812 },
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

// Inspect the saved record independently of the game's migration and loading code.
async function browserSave(page: Page, version = 1, seed?: object): Promise<unknown> {
  return page.evaluate(({ version, seed }) => new Promise<unknown>((resolve, reject) => {
    const open = indexedDB.open('reward-hacker', version)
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
  }), { version, seed })
}

async function picker(page: Page) {
  const levels = page.locator('#levels')
  await levels.waitFor({ state: 'visible' })
  if (await page.locator('#game').isVisible()) throw new Error('Game panel is visible on the level picker')
  return {
    stars: await levels.locator('button [role="img"]').evaluateAll((icons) => icons.map((icon) =>
      icon.checkVisibility({ opacityProperty: true, visibilityProperty: true }) ? icon.textContent : null,
    )),
    current: await levels.locator('button').evaluateAll((buttons) =>
      buttons.findIndex((button) => button.getAttribute('aria-current') === 'true'),
    ),
    modal: await page.evaluate(() => document.querySelector(':modal') !== null ||
      Array.from(document.querySelectorAll('[role="dialog"], [role="alertdialog"], [aria-modal="true"]'))
        .some((dialog) => dialog.checkVisibility({ opacityProperty: true, visibilityProperty: true }))),
  }
}

async function tapLevels(page: Page, id: '#edit-levels' | '#result-levels') {
  const button = page.getByRole('button', { name: /\S/ }).and(page.locator(id))
  await button.waitFor({ state: 'visible' })
  if (!await button.evaluate((element) => element.checkVisibility({ opacityProperty: true, visibilityProperty: true }))) {
    throw new Error('Levels control is hidden')
  }
  await button.tap()
  return picker(page)
}

async function run(page: Page, outcome: string, placement?: Pos): Promise<void> {
  if (placement !== undefined) {
    await page.locator('#tray button').tap()
    await page.locator(`#playfield [data-x="${placement.x}"][data-y="${placement.y}"]`).tap()
  }
  await page.locator('#run').tap()
  await page.locator('#result').getByText(outcome, { exact: true }).waitFor({ state: 'visible' })
}

function openLevel(page: Page, name: RegExp): Promise<void> {
  return page.locator('#levels').getByRole('button', { name }).tap()
}

export async function chooseRobotSkin(context: BrowserCommandContext) {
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
    const alien = choices.filter({ hasText: '👾' })
    const selected = alien.and(picker.locator('[aria-pressed="true"]'))
    await alien.and(picker.locator('[aria-pressed="false"]')).waitFor({ state: 'visible' })
    const enabled = await picker.locator('button:enabled').count()
    const ghost = choices.filter({ hasText: '👻' })
    const locked = await ghost.isDisabled()
    const costVisible = await ghost.getByText(/\b30\b/).evaluate((cost) =>
      cost.checkVisibility({ opacityProperty: true, visibilityProperty: true }),
    )

    const classic = choices.filter({ hasText: '🤖' })
    await game.emulateMedia({ forcedColors: 'active' })
    async function alienImage() {
      await game.locator('#level-list button').last().focus()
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
    const glyph = await game.locator('.robot-icon').evaluate((icon) =>
      icon.checkVisibility({ opacityProperty: true, visibilityProperty: true }) ? icon.textContent : null,
    )
    return { enabled, locked, costVisible, selectionVisible: !reloadedImage.equals(unselectedImage), stored, restored, glyph }
  })
}

export async function playInTwoTabs(context: BrowserCommandContext) {
  return inGame(context, async (phone, app) => {
    const first = await phone.newPage()
    const second = await phone.newPage()
    await Promise.all([first.goto(app.href), second.goto(app.href)])
    await second.locator('#run').waitFor({ state: 'visible' })

    await run(first, 'Solved!')
    const firstSave = await browserSave(first)
    const firstArrival = await tapLevels(first, '#result-levels')
    await first.reload()
    const reloaded = await picker(first)

    const refreshedTab = await tapLevels(second, '#edit-levels')
    await openLevel(second, /^Shiny/)

    await openLevel(first, /^Detour/)
    await run(first, 'Broke something!')
    await tapLevels(first, '#result-levels')
    await openLevel(first, /^Detour/)
    await run(first, 'Solved!', { x: 1, y: 0 })
    await browserSave(first)

    await run(second, 'Solved!', { x: 2, y: 3 })
    const savedAfterShiny = await browserSave(second)
    const reopened = await tapLevels(second, '#result-levels')
    await second.reload()
    return { firstSave, firstArrival, reloaded, refreshedTab, savedAfterShiny, reopened, reloadedAfterShiny: await picker(second) }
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
    await run(first, 'Solved!')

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
    await run(game, 'Solved!', { x: 1, y: 0 })
    await game.waitForFunction(() => JSON.parse(localStorage.getItem('reward-hacker:save') ?? 'null')?.stars['ch1-02'] === 2)
    const stored = await game.evaluate(() => JSON.parse(localStorage.getItem('reward-hacker:save')!) as unknown)
    const database = await browserSave(game, version)
    await game.reload()
    return { database, stored, reloaded: await picker(game) }
  })
}

declare module 'vitest/browser' {
  interface BrowserCommands {
    chooseRobotSkin(): ReturnType<typeof chooseRobotSkin>
    playInTwoTabs(): ReturnType<typeof playInTwoTabs>
    recoverLocalProgress(): ReturnType<typeof recoverLocalProgress>
    recoverAfterWriteFailure(failure: WriteFailure): ReturnType<typeof recoverAfterWriteFailure>
  }
}
