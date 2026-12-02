import type {} from '@vitest/browser-playwright'
import type { BrowserContext, Page } from 'playwright'
import type { BrowserCommandContext } from 'vitest/node'
import type { Pos } from '../sim/model'

function deleteSaveDatabase(): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase('reward-hacker')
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
      (route) => route.fulfill({ contentType: 'text/javascript', body: 'export default { maxTicks: 200, tickMs: 40 }' }),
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
  return {
    stars: await levels.locator('button [role="img"]').evaluateAll((icons) => icons.map((icon) =>
      icon.checkVisibility({ opacityProperty: true, visibilityProperty: true }) ? icon.textContent : null,
    )),
    modal: await page.evaluate(() => document.querySelector(':modal') !== null ||
      Array.from(document.querySelectorAll('[role="dialog"], [role="alertdialog"], [aria-modal="true"]'))
        .some((dialog) => dialog.checkVisibility({ opacityProperty: true, visibilityProperty: true }))),
  }
}

async function tapLevels(page: Page, id: '#edit-levels' | '#result-levels'): Promise<void> {
  const button = page.locator(id)
  await button.waitFor({ state: 'visible' })
  if (!await button.evaluate((element) => element.checkVisibility({ opacityProperty: true, visibilityProperty: true }))) {
    throw new Error('Levels control is hidden')
  }
  await button.tap()
  await page.locator('#levels').waitFor({ state: 'visible' })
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

export async function playInTwoTabs(context: BrowserCommandContext) {
  return inGame(context, async (phone, app) => {
    const first = await phone.newPage()
    const second = await phone.newPage()
    await Promise.all([first.goto(app.href), second.goto(app.href)])
    await second.locator('#run').waitFor({ state: 'visible' })

    await run(first, 'Solved!')
    const firstSave = await browserSave(first)
    await first.reload()
    const reloaded = await picker(first)

    await openLevel(first, /^Detour/)
    await run(first, 'Broke something!')
    await tapLevels(first, '#result-levels')

    await tapLevels(second, '#edit-levels')
    await openLevel(second, /^Shiny/)
    await run(second, 'Solved!', { x: 2, y: 3 })
    const both = await browserSave(second)
    await tapLevels(second, '#result-levels')
    const reopened = await picker(second)
    await second.reload()
    const bothReloaded = await picker(second)
    return { firstSave, reloaded, both, reopened, bothReloaded }
  })
}

export async function recoverLocalProgress(context: BrowserCommandContext) {
  return inGame(context, async (phone, app) => {
    const game = await phone.newPage()
    const seed = new URL('/save-fixture.html', app)
    await game.route(seed.href, (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }))
    await game.goto(seed.href)
    await game.evaluate(() => localStorage.setItem('reward-hacker:save', JSON.stringify({
      version: 1, progress: { current: 'ch1-02' }, stars: { 'ch1-01': 3 }, settings: { sound: false },
    })))
    await browserSave(game, 2)
    // The app opens schema v1, so a native v2 database rejects it with VersionError.
    await game.goto(app.href)
    const blocked = await picker(game)

    await game.evaluate(deleteSaveDatabase)
    await game.reload()
    const empty = await picker(game)
    const imported = await browserSave(game)

    await browserSave(game, 1, {
      version: 1, progress: { current: 'ch1-02' }, stars: { 'ch1-01': 2, 'ch1-03': 2 }, settings: { speed: 2 },
    })
    await game.reload()
    const older = await picker(game)
    const merged = await browserSave(game)
    return { blocked, empty, imported, older, merged }
  })
}

export async function recoverAfterWriteFailure(context: BrowserCommandContext) {
  return inGame(context, async (phone, app) => {
    const game = await phone.newPage()
    await game.goto(app.href)
    await run(game, 'Solved!')

    // A native upgrade closes the app's open connection before the next write.
    await browserSave(game, 2)
    await game.locator('#next').tap()
    await run(game, 'Solved!', { x: 1, y: 0 })
    await game.waitForFunction(() => localStorage.getItem('reward-hacker:save') !== null)
    const stored = await game.evaluate(() => JSON.parse(localStorage.getItem('reward-hacker:save')!) as unknown)
    await game.reload()
    return { stored, reloaded: await picker(game) }
  })
}

declare module 'vitest/browser' {
  interface BrowserCommands {
    playInTwoTabs(): ReturnType<typeof playInTwoTabs>
    recoverLocalProgress(): ReturnType<typeof recoverLocalProgress>
    recoverAfterWriteFailure(): ReturnType<typeof recoverAfterWriteFailure>
  }
}
