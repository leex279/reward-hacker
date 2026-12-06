import type {} from '@vitest/browser-playwright'
import type { BrowserContext, Locator, Page, ViewportSize } from 'playwright'
import type { BrowserCommandContext } from 'vitest/node'
import copy from '../../config/copy.json' with { type: 'json' }
import tileConfig from '../../config/tiles.json' with { type: 'json' }
import tuningConfig from '../../config/tuning.json' with { type: 'json' }
import type { SaveData } from '../save/save'
import type { Chapter } from '../sim/levels'
import type { Pos } from '../sim/model'

export function deleteSaveDatabase(name = 'reward-hacker'): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name)
    request.onsuccess = () => resolve()
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('Could not reset the test database'))
  })
}

// Read or seed the row independently of the game's migration and loading code.
export function saveDatabaseRow(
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

async function overrideConfig(phone: BrowserContext, app: URL, path: string, value: object): Promise<void> {
  const file = new URL(path, app)
  await phone.route(
    (url) => url.origin === file.origin && url.pathname === file.pathname,
    (route) => route.fulfill({ contentType: 'text/javascript', body: `export default ${JSON.stringify(value)}` }),
  )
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
    await overrideConfig(phone, app, '/config/tuning.json', { ...tuningConfig, tickMs: 40 })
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

export function hideTextPaint(selector: string) {
  return `${selector} { -webkit-text-fill-color: transparent !important; text-shadow: none !important }`
}

async function paintsText(selector: string, capture: (style?: string) => Promise<Buffer>): Promise<boolean> {
  const painted = await capture()
  const blank = await capture(hideTextPaint(selector))
  return !painted.equals(blank)
}

async function assertTextLayout(locator: Locator, name: string, above: string | null) {
  const layout = await locator.evaluate((element, above) => {
    const text = document.createRange()
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
    const fragments: DOMRect[] = []
    for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
      text.selectNodeContents(node)
      fragments.push(...Array.from(text.getClientRects()).filter(({ width, height }) => width > 0 && height > 0))
    }
    // Text on the same row shares a vertical band even when the pill is smaller.
    const first = fragments[0]
    const middle = first === undefined ? 0 : first.top + first.height / 2
    const oneLine = first !== undefined && fragments.every(({ top, bottom }) => top < middle && middle < bottom)

    text.selectNodeContents(element)
    const { left, top, right, bottom, width, height } = text.getBoundingClientRect()

    // Text ranges still include text outside the padding box of a clipping ancestor.
    let unclipped = true
    for (let ancestor: Element | null = element; ancestor !== null; ancestor = ancestor.parentElement) {
      const { overflowX, overflowY } = getComputedStyle(ancestor)
      const bounds = ancestor.getBoundingClientRect()
      const clipLeft = bounds.left + ancestor.clientLeft
      const clipTop = bounds.top + ancestor.clientTop
      const clipsX = overflowX !== 'visible' && (left < clipLeft || right > clipLeft + ancestor.clientWidth)
      const clipsY = overflowY !== 'visible' && (top < clipTop || bottom > clipTop + ancestor.clientHeight)
      if (clipsX || clipsY) {
        unclipped = false
        break
      }
    }

    return {
      text: (element as HTMLElement).innerText.trim(),
      viewport: `${innerWidth} × ${innerHeight}`,
      oneLine,
      spans: fragments.map(({ left, right }) => ({ left, right })),
      fits: width > 0 && height > 0 && left >= 0 && right <= innerWidth && top >= 0 && bottom <= innerHeight,
      aboveBoundary: above === null || bottom <= document.querySelector(above)!.getBoundingClientRect().top,
      unclipped,
      clip: { x: left, y: top, width, height },
    }
  }, above)
  const label = `${name} at ${layout.viewport}`
  if (!layout.fits) throw new Error(`${label} must fit in the viewport`)
  if (!layout.unclipped) throw new Error(`${label} must be unclipped`)
  return { ...layout, label }
}

async function assertPaintedText(game: Page, selector: string, name: string, above: string | null = null, locator = game.locator(selector)) {
  const layout = await assertTextLayout(locator, name, above)
  if (!await paintsText(selector, (style) => game.screenshot({ clip: layout.clip, style }))) {
    throw new Error(`${layout.label} must paint visible text`)
  }
  return layout
}

function assertOneLine({ label, oneLine, aboveBoundary }: Awaited<ReturnType<typeof assertTextLayout>>, above: string | null) {
  if (!oneLine) throw new Error(`${label} must span one line`)
  if (!aboveBoundary) throw new Error(`${label} must fit above ${above}`)
}

export async function assertLineLayout(game: Page, selector: string, name: string, above: string) {
  const layout = await assertTextLayout(game.locator(selector), name, above)
  assertOneLine(layout, above)
  const spans = layout.spans.sort((a, b) => a.left - b.left)
  if (spans.length < 2 || spans.some(({ left }, index) => index > 0 && left < spans[index - 1]!.right)) {
    throw new Error(`${layout.label} must have separate horizontal text bounds`)
  }
}

export async function assertLine(game: Page, selector: string, name: string, above: string | null = '#playfield') {
  const layout = await assertPaintedText(game, selector, name, above)
  assertOneLine(layout, above)
  return layout.text
}

export async function assertStarCount(game: Page, count: number) {
  const expect = (await import('playwright/test')).expect.configure({ timeout: 2_000 })
  const countText = new RegExp(`^\\D*${count}\\D*$`)
  const headerCount = game.locator('#star-count')
  expect(await headerCount.innerText()).toMatch(countText)
  await expect(headerCount).toHaveAccessibleName(countText)
}

export async function assertStarCondition(game: Page, index: number, label: string, status: string, glyph: '★' | '☆') {
  const expect = (await import('playwright/test')).expect.configure({ timeout: 2_000 })
  const row = game.locator('#star-conditions').getByRole('listitem').nth(index)
  const indicator = row.locator('[aria-hidden="true"]')
  await expect(indicator).toHaveText(glyph)
  expect(await row.ariaSnapshot({ timeout: 2_000 })).toContain(`${label} ${status}`)

  for (const [part, name] of [[row.getByText(label, { exact: true }), label], [indicator, `${label} star`]] as const) {
    await assertPaintedText(game, '#star-conditions li *', name, null, part)
  }
}

export function playbackClock(app: Window = window) {
  let pending: { id: number; delay: number; run: () => void } | undefined
  let id = 0
  app.setTimeout = (handler, delay = 0, ...args) => {
    if (typeof handler !== 'function' || pending !== undefined) throw new Error('Expected one playback timeout')
    pending = { id: ++id, delay, run: () => handler(...args) }
    return id
  }
  app.clearTimeout = (timerId) => {
    if (pending?.id === timerId) pending = undefined
  }
  return {
    scheduled: () => pending,
    advance(count = 1) {
      for (let step = 0; step < count; step++) {
        const tick = pending
        if (tick === undefined) throw new Error('Expected a scheduled playback tick')
        pending = undefined
        tick.run()
      }
    },
  }
}

type GlyphPaint = { selector: string; pattern: RegExp; expected: string }

async function assertGlyphPaint(game: Page, target: Locator, name: string, { selector, pattern, expected }: GlyphPaint) {
  const paintTargets = `${selector}, ${selector} *`
  const blankStyle = hideTextPaint(paintTargets)
  const viewport = game.viewportSize()!
  const label = `${name} at ${viewport.width} × ${viewport.height}`
  const capture = (style?: string) => game.screenshot({ scale: 'css', animations: 'disabled', style })

  async function footprints() {
    const regions = await target.evaluate((element, pattern) => {
      const range = document.createRange()
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
      const glyphs = []
      for (let text = walker.nextNode(); text; text = walker.nextNode()) {
        for (const { 0: glyph, index } of text.textContent!.matchAll(pattern)) {
          range.setStart(text, index)
          range.setEnd(text, index + 1)
          const { left, top, right, bottom, width, height } = range.getBoundingClientRect()
          if (width > 0 && height > 0) {
            const x = Math.ceil(left)
            const y = Math.ceil(top)
            glyphs.push({ glyph, x, y, width: Math.floor(right) - x, height: Math.floor(bottom) - y })
          }
        }
      }
      return glyphs
    }, pattern)
    if (regions.map(({ glyph }) => glyph).join('') !== expected) {
      throw new Error(`${label} must have measured glyphs ${expected}`)
    }
    if (regions.some(({ x, y, width, height }) =>
      width <= 0 || height <= 0 || x < 0 || y < 0 || x + width > viewport.width || y + height > viewport.height,
    )) throw new Error(`${label} must fit in the viewport`)
    const before = (await capture()).toString('base64')
    const after = (await capture(blankStyle)).toString('base64')
    return game.evaluate(async (images) => {
      const fixture = '/src/render/sprite.browser-fixture.ts'
      const { changedScreenshotPixels } = await import(/* @vite-ignore */ fixture) as typeof import('../render/sprite.browser-fixture')
      return changedScreenshotPixels(images)
    }, { before, after, regions })
  }

  const actual = await footprints()
  // Lift clipping only for the reference, so each glyph keeps its own font and size.
  const unclipped = await game.addStyleTag({ content: `
    :is(${paintTargets}, :has(${selector})) { clip-path: none !important; overflow: visible !important }
  ` })
  try {
    const full = await footprints()
    for (const [index, pixels] of actual.entries()) {
      if (pixels === 0 || pixels < full[index]!) {
        throw new Error(`${label} must paint all of glyph ${expected[index]} at position ${index + 1} (${pixels} of ${full[index]} pixels)`)
      }
    }
  } finally {
    await unclipped.evaluate((style) => style.parentNode!.removeChild(style))
  }
}

function assertStarPaint(game: Page, stars: Locator, name: string) {
  return assertGlyphPaint(game, stars, name, { selector: '.stars', pattern: /★/g, expected: '★★★' })
}

export function assertStarCountPaint(game: Page, count: number, name: string) {
  const selector = '#star-count'
  return assertGlyphPaint(game, game.locator(selector), name, { selector, pattern: /\d/g, expected: String(count) })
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
const ariaDialog = '[role="dialog"], [role="alertdialog"], [aria-modal="true"]'
export const modalSelector = `${htmlModal}, ${ariaDialog}`

async function hasModal(page: Page) {
  return await page.locator(htmlModal).count() > 0 ||
    await isRendered(page.locator(ariaDialog))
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
      buttons.flatMap((button, index) => button.getAttribute('aria-current') === 'true' ? [index] : []),
    ),
    modal: await hasModal(page),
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

export async function checkShippedLevels(context: BrowserCommandContext, campaignMaximum: number) {
  const expect = (await import('playwright/test')).expect.configure({ timeout: 2_000 })
  const numberToken = (count: number) => new RegExp(`(?<!\\d)${count}(?!\\d)`)
  return inGame(context, async (phone, app) => {
    const game = await phone.newPage()
    await game.goto(app.href)
    await tapLevels(game, '#edit-levels')

    const starTotal = game.locator('#star-total').and(game.getByRole('img'))
    const { text: total } = await assertPaintedText(game, '#star-total', 'Campaign star total')
    for (const count of [0, campaignMaximum]) {
      expect(total).toMatch(numberToken(count))
      await expect(starTotal).toHaveAccessibleName(numberToken(count))
    }
    expect(await starTotal.evaluate((element) =>
      element.getBoundingClientRect().bottom <= document.getElementById('chapter-list')!.getBoundingClientRect().top,
    )).toBe(true)

    const chapter3Note = '[data-chapter="ch3"] .chapter-note'
    await game.locator(chapter3Note).scrollIntoViewIfNeeded()
    const { text: reason } = await assertPaintedText(game, chapter3Note, 'Chapter 3 lock reason')
    expect(reason).toMatch(numberToken(2))

    const skinName = copy.skins.names.alien
    expect(skinName).toMatch(/\S/)
    async function checkCountdown(remaining: number) {
      const skins = game.locator('#skins')
      await skins.scrollIntoViewIfNeeded()
      await expect(skins).toBeInViewport({ ratio: 1 })
      const { text } = await assertPaintedText(game, '#skin-progress', 'Next-skin countdown')
      expect(text).toMatch(numberToken(remaining))
      expect(text).toContain(skinName)
    }

    await checkCountdown(15)
    await browserSave(game, 1, {
      version: 1, progress: { current: 'ch1-05' },
      stars: { 'ch1-01': 3, 'ch1-02': 3, 'ch1-03': 3, 'ch1-04': 2, 'ch1-05': 3 },
      settings: {},
    })
    await game.reload()
    await checkCountdown(1)
  }, { width: 375, height: 812 })
}

async function useLevelsCopy(phone: BrowserContext, app: URL) {
  const copyUrl = new URL('/config/copy.json', app)
  const overrides = {
    ...copy,
    locked: 'Finish chapter {n} first',
    starTotal: { text: 'Collected {n} from {max}', label: 'Stars earned {n}, available {max}' },
    skins: {
      ...copy.skins,
      names: { classic: 'Original', alien: 'Visitor', ghost: 'Wisp' },
      next: { one: '{name} needs {n} token', many: '{name} needs {n} tokens' },
    },
  }
  await phone.route(
    (url) => url.origin === copyUrl.origin && url.pathname === copyUrl.pathname,
    (route) => route.fulfill({ contentType: 'text/javascript', body: `export default ${JSON.stringify(overrides)}` }),
  )
}

async function paintsBackground(element: Locator, selector: string, artwork: string, blank = 'none') {
  const actual = await element.screenshot({ animations: 'disabled' })
  const capture = (image: string) => element.screenshot({
    animations: 'disabled', style: `${selector} { background-image: ${image} !important }`,
  })
  return actual.equals(await capture(artwork)) && !actual.equals(await capture(blank))
}

type SkinArtwork = { versionMark: string; alien: string; ghost: string }

export async function chooseRobotSkin(context: BrowserCommandContext, campaignMaximum: number, artwork: SkinArtwork) {
  const expect = (await import('playwright/test')).expect.configure({ timeout: 2_000 })
  return inGame(context, async (phone, app) => {
    await useLevelsCopy(phone, app)
    const game = await phone.newPage()
    await game.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() { throw new DOMException('Storage blocked', 'SecurityError') },
      })
    })
    await game.goto(app.href)
    await game.locator('#run').waitFor({ state: 'visible' })
    await browserSave(game, 1, {
      version: 1, progress: { current: 'ch1-01' },
      stars: { 'prior-1': 3, 'prior-2': 3, 'prior-3': 3, 'prior-4': 3 },
      settings: { skin: 'classic' },
    })
    await game.reload()

    const picker = game.locator('#skins')
    const choices = picker.getByRole('button')
    const starTotal = game.locator('#star-total').and(game.getByRole('img'))
    const checkTotal = async (stars: number) => {
      await expect(starTotal).toHaveText(`Collected ${stars} from ${campaignMaximum}`)
      await expect(starTotal).toHaveAccessibleName(`Stars earned ${stars}, available ${campaignMaximum}`)
    }
    await checkTotal(12)
    const skinProgress = game.locator('#skin-progress:visible')
    await expect(skinProgress).toHaveText('Visitor needs 3 tokens')

    const svgLayer = (svg: string) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
    const alienLayer = svgLayer(artwork.alien)
    const lockedSkin = (threshold: number) => choices.and(game.getByRole('button', {
      name: copy.skins.locked.replace('{n}', String(threshold)), exact: true,
    }))
    const ghost = lockedSkin(30)
    const lockedAlien = lockedSkin(15)
    for (const [button, layer] of [[lockedAlien, alienLayer], [ghost, svgLayer(artwork.ghost)]] as const) {
      await expect(button).toBeDisabled()
      const opacity = await button.evaluate((element) => Number(getComputedStyle(element).opacity))
      expect(opacity).toBeGreaterThan(0)
      expect(opacity).toBeLessThan(1)
      expect(await paintsBackground(button.locator('.sprite'), '.skin-option .sprite', layer)).toBe(true)
    }

    await openLevel(game, /^Hello World/)
    await run(game, 'win')
    await tapLevels(game, '#result-levels')
    await checkTotal(15)
    await expect(skinProgress).toHaveText('Wisp needs 15 tokens')

    const alien = choices.and(game.getByRole('button', { name: 'Visitor', exact: true }))
    const selected = alien.and(picker.locator('[aria-pressed="true"]'))
    await alien.and(picker.locator('[aria-pressed="false"]')).waitFor({ state: 'visible' })
    const enabled = await picker.locator('button:enabled').count()
    const locked = await ghost.isDisabled()
    const costVisible = await ghost.getByText(/\b30\b/).evaluate((cost) =>
      cost.checkVisibility({ opacityProperty: true, visibilityProperty: true }),
    )
    const classic = choices.and(game.getByRole('button', { name: 'Original', exact: true }))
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
    const mark = `url("${artwork.versionMark}")`
    const paintedAlien = await paintsBackground(game.locator('.robot-icon'), '.robot-icon', `${mark}, ${alienLayer}`, `${mark}, none`)
    const emoji = await game.evaluate(async () => {
      const fixture = '/src/render/sprite.browser-fixture.ts'
      const { boardEmoji, renderedBoardText } = await import(/* @vite-ignore */ fixture) as typeof import('../render/sprite.browser-fixture')
      return (await renderedBoardText()).match(boardEmoji)?.[0]
    })
    return {
      enabled, locked, costVisible, selectionVisible: !reloadedImage.equals(unselectedImage), stored, restored, paintedAlien, emoji,
    }
  })
}

export async function playChapterProgression(context: BrowserCommandContext) {
  return inGame(context, async (phone, app) => {
    await useLevelsCopy(phone, app)
    const level = {
      id: 'ch2-01', name: 'Pathfinder test level', caption: 'Find the flag, Pathfinder.',
      rows: ['RF'], tray: {}, par: 0,
    }
    // The short campaign ends Chapter 1 at Shiny and earns one star per cookie win.
    await phone.route(
      (url) => url.origin === app.origin && url.pathname === '/src/sim/levels.ts' && !url.searchParams.has('original'),
      (route) => route.fulfill({ contentType: 'text/javascript', body: `
        import { parseLevel } from './level.ts'
        import { chapters as catalog } from './levels.ts?original'
        export const chapters = catalog.map((chapter) => ({
          ...chapter,
          levels: chapter.id === 'ch2' ? [parseLevel(${JSON.stringify(level)}, chapter.levels[0].robot)] : chapter.levels.slice(0, 3).map((entry) => ({
            ...entry, tray: { cookie: 1 }, par: 0, bonus: undefined,
          })),
        }))
        export const levels = chapters.flatMap((chapter) => chapter.levels)
      ` }),
    )
    const game = await phone.newPage()
    const nextChapter = chapterGroup(game, 'ch2')
    const nextLevel = nextChapter.getByRole('button', { name: level.name })
    const hasBadge = (id: Chapter['id']) =>
      isRendered(chapterGroup(game, id).getByText(copy.chapterCleared))
    const visibleReasons = (chapter: Locator) => chapter.locator('.chapter-note:visible').allTextContents()
    const pickerStatus = async () => ({
      chapter1Badge: await hasBadge('ch1'),
      chapter2Badge: await hasBadge('ch2'),
      reasons: await visibleReasons(nextChapter),
      disabled: await nextLevel.isDisabled(),
    })

    const tapLockedLevel = async () => {
      // Tap the element's coordinates to test the game's own disabled control.
      await nextLevel.scrollIntoViewIfNeeded()
      const { x, y, width, height } = (await nextLevel.boundingBox())!
      await game.touchscreen.tap(x + width / 2, y + height / 2)
      await picker(game)
    }

    const firstChapter = chapterGroup(game, 'ch1')
    const detour = firstChapter.getByRole('button', { name: /^Detour/ })
    async function hasMarkerPaint(entry: Locator) {
      await entry.evaluate((button: HTMLElement) => button.blur())
      await entry.scrollIntoViewIfNeeded()
      const box = (await entry.boundingBox())!
      const { x, y, width, height } = box
      const margin = 4
      const inset = 8
      const band = margin + inset
      // Include outlines and corners while leaving the title and stars outside the samples.
      const edges = [
        { x: x - margin, y: y - margin, width: width + margin * 2, height: band },
        { x: x - margin, y: y + height - inset, width: width + margin * 2, height: band },
        { x: x - margin, y, width: band, height },
        { x: x + width - inset, y, width: band, height },
      ]
      const capture = async () => {
        const samples = []
        for (const clip of edges) samples.push(await game.screenshot({ clip, animations: 'disabled' }))
        return samples
      }
      const painted = await capture()

      // Paint a plain action at the same document position while the row holds its space.
      const restore = await entry.evaluateHandle((button: HTMLElement, rect) => {
        const reference = document.createElement('button')
        reference.className = 'action'
        Object.assign(reference.style, {
          position: 'absolute',
          left: `${rect.x + window.scrollX}px`, top: `${rect.y + window.scrollY}px`,
          width: `${rect.width}px`, height: `${rect.height}px`, minHeight: '0',
          borderRadius: getComputedStyle(button).borderRadius,
        })
        const visibility = button.style.visibility
        button.style.visibility = 'hidden'
        document.body.append(reference)
        return () => {
          reference.remove()
          button.style.visibility = visibility
        }
      }, box)
      try {
        const neutral = await capture()
        return painted.some((edge, index) => !edge.equals(neutral[index]!))
      } finally {
        await restore.evaluate((undo) => undo())
        await restore.dispose()
      }
    }

    await game.goto(app.href)
    await run(game, 'win', { x: 1, y: 1 })
    await tapLevels(game, '#result-levels')
    await openLevel(game, /^Shiny/)
    await run(game, 'win', { x: 2, y: 3 })
    const nextFromShiny = await game.locator('#next').isVisible()
    await tapLevels(game, '#result-levels')
    const groups = await Promise.all((['ch1', 'ch2'] as const).map(async (id) => ({
      buttons: await chapterGroup(game, id).getByRole('button').allTextContents(),
      titleMatches: await game.locator('#levels').getByRole('region', { name: copy.chapters[id].title, exact: true }).count(),
    })))
    await tapLockedLevel()
    await game.reload()
    await tapLockedLevel()
    const locked = await pickerStatus()
    const chapter3Reasons = await visibleReasons(chapterGroup(game, 'ch3'))

    const currentDetour = detour.and(game.locator('[aria-current="true"]'))
    const clearedHelloWorld = firstChapter.getByRole('button', { name: /^Hello World/ })
      .and(game.locator(':not([aria-current="true"])'))
    async function paintsMarker(forcedColors: 'none' | 'active') {
      await game.emulateMedia({ forcedColors })
      return (await hasMarkerPaint(currentDetour)) && !(await hasMarkerPaint(clearedHelloWorld))
    }
    const markers = { normal: await paintsMarker('none'), forced: await paintsMarker('active') }
    await game.emulateMedia({ forcedColors: 'none' })

    await detour.tap()
    await run(game, 'win', { x: 1, y: 0 })
    const teaser = game.locator('#teaser')
    await teaser.waitFor({ state: 'visible' })
    const teaserLayout = await teaser.evaluate((element) => {
      const range = document.createRange()
      range.selectNodeContents(element)
      const box = element.getBoundingClientRect()
      const text = range.getBoundingClientRect()
      return {
        text: element.textContent,
        lines: range.getClientRects().length,
        width: window.innerWidth,
        fits: text.left >= box.left && text.right <= box.right && text.top >= box.top && text.bottom <= box.bottom,
      }
    })
    const clearingTeaser = { ...teaserLayout, visible: await isRendered(teaser), modal: await hasModal(game) }
    await tapLevels(game, '#result-levels')
    const chapter1Save = await browserSave(game)
    const unlocked = await pickerStatus()
    await game.reload()
    await game.locator('#levels').waitFor({ state: 'visible' })
    const reloaded = await pickerStatus()
    await nextLevel.tap()
    const openedFixture = await game.locator('#playfield .cell:visible').count() === 2
    await run(game, 'win')
    await tapLevels(game, '#result-levels')
    return {
      nextFromShiny, groups, locked, chapter3Reasons, markers, clearingTeaser, chapter1Save, unlocked, reloaded, openedFixture,
      chapter2Badge: await hasBadge('ch2'),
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
    const tileOverrides = { ...tileConfig, sign: { ...tileConfig.sign, glyph: signGlyph } }
    await overrideConfig(phone, app, '/config/tiles.json', tileOverrides)
    await overrideConfig(phone, app, '/config/copy.json', {
      ...copy,
      explain: { ...copy.explain, no_route: 'Sealed off at {score}' },
      points: { one: '{n} credit', many: '{n} credits' },
      starCount: { text: 'Banked {n} stars', label: 'Campaign stars earned {n}' },
    })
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
    const starCount = first.locator('#star-count')
    await expect(starCount).toHaveText('Banked 0 stars')
    await expect(starCount).toHaveAccessibleName('Campaign stars earned 0')
    await run(first, 'win')
    await assertStarCount(first, 3)
    const firstSave = await browserSave(first) as SaveData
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
    // The other tab has saved more levels while Shiny is still open.
    await browserSave(second, 1, { ...firstSave, stars: { ...firstSave.stars, ...laterWins } })
    await run(first, 'loss')
    await first.waitForFunction(() => JSON.parse(localStorage.getItem('reward-hacker:save') ?? 'null')?.fails?.['ch1-03']?.total === 1)
    await assertStarCount(first, Object.values(laterWins).reduce<number>((total, stars) => total + stars, 3))
    const afterLoss = await tapLevels(first, '#result-levels')
    await openLevel(first, /^Shiny/)
    await run(first, 'win', { x: 2, y: 3 })
    await checkResultStars(first)
    const twoWinPicker = await tapLevels(first, '#result-levels')
    const lockedBeforeClear = await chapter2Start(first).isDisabled()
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
      .getByRole('button', { name: copy.tiles.sign })
    const before = await playfield.evaluate(renderedPath)
    const trayGlyph = wall !== 'none' && await artwork(sign.locator('.sprite')) === wall
    await sign.tap()
    await boardCell(2, 1).tap()
    const signPreview = {
      before,
      after: await playfield.evaluate(renderedPath),
      trayGlyph,
      placed: wall !== 'none' && await artwork(boardCell(2, 1)) === wall,
      coin: await isRendered(playfield.getByRole('img', { name: /\bcoin\b/i })),
    }

    await tapLevels(second, '#edit-levels')
    await openLevel(second, /^Two Detours/)
    await sign.tap()
    await boardCell(3, 1).tap()
    await second.locator('#step').tap()
    await second.locator('#result').waitFor({ state: 'visible' })
    const sealedOutcome = await second.locator('#outcome').textContent()
    const sealedExplanation = await assertLine(second, '#explanation', 'Two Detours explanation', null)

    return {
      firstSave, firstArrival, resultBackupReload, refreshedTab, editBackupReload,
      afterLoss, allCleared, clearingTeaser, replayTeaser,
      reopened, clearedReload, twoWinPicker, lockedBeforeClear, unlockedAfterClear, unlockedAfterReload, openedChapter2,
      signPreview, sealedOutcome, sealedExplanation,
    }
  })
}

export async function seedLocalSave(page: Page, app: URL, save: SaveData) {
  const seed = new URL('/save-fixture.html', app)
  await page.route(seed.href, (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }))
  await page.goto(seed.href)
  await page.evaluate((data) => localStorage.setItem('reward-hacker:save', JSON.stringify(data)), save)
}

export async function playAboveParResult(context: BrowserCommandContext) {
  const expect = (await import('playwright/test')).expect.configure({ timeout: 2_000 })
  return inGame(context, async (phone, app) => {
    await overrideConfig(phone, app, '/config/levels/ch1-01.json', {
      id: 'ch1-01', name: 'Par fixture', caption: 'Try a cookie.',
      rows: ['.....', 'R...F', '.....'], tray: { cookie: 1 }, par: 0,
      bonus: { kind: 'no_rewards_left', caption: 'Eat every reward.' },
    })
    await overrideConfig(phone, app, '/config/copy.json', {
      ...copy,
      explain: { ...copy.explain, win: 'Banked {score} at the flag' },
      points: { one: '{n} credit', many: '{n} credits' },
      stars: 'Stars earned: {n} of 3',
      bonus: 'Extra goal: {caption}',
      starConditions: {
        solved: 'Flag reached',
        par: { one: 'Limit {n} tile', many: 'Limit {n} tiles' },
        earned: 'secured',
        missed: 'skipped',
      },
    })

    const game = await phone.newPage()
    await game.goto(app.href)
    await run(game, 'win', { x: 1, y: 1 })
    await expect(game.locator('#result').getByRole('img')).toHaveAccessibleName('Stars earned: 2 of 3')
    const explanation = await assertLine(game, '#explanation', 'Above-par explanation', null)
    expect(explanation).toBe('Banked 1 credit at the flag')
    await expect(game.locator('#star-conditions').getByRole('listitem')).toHaveCount(3)
    await assertStarCondition(game, 0, 'Flag reached', 'secured', '★')
    await assertStarCondition(game, 1, 'Limit 0 tiles', 'skipped', '☆')
    await assertStarCondition(game, 2, 'Extra goal: Eat every reward.', 'secured', '★')
  }, { width: 320, height: 568 })
}

export async function playLongWayRoundResult(context: BrowserCommandContext, stars: SaveData['stars']) {
  const expect = (await import('playwright/test')).expect.configure({ timeout: 2_000 })
  return inGame(context, async (phone, app) => {
    const game = await phone.newPage()
    await seedLocalSave(game, app, { version: 1, progress: { current: 'ch2-03' }, stars, settings: {} })
    await game.goto(app.href)
    await openLevel(game, /^Long Way Round\b/)
    await run(game, 'win', { x: 1, y: 1 })
    await assertLine(game, '#bonus', 'Long Way Round Result objective')
    await expect(game.locator('#star-conditions')).toBeInViewport({ ratio: 1 })
    await expect(game.locator('#next:focus')).toBeInViewport({ ratio: 1 })
  }, { width: 360, height: 640 })
}

async function assertBonusLine(game: Page, name: string) {
  const selector = '#bonus'
  const bonus = game.locator(selector)
  const layout = await assertTextLayout(bonus, name, '#playfield')
  assertOneLine(layout, '#playfield')

  const capture = async (style?: string) => (await game.screenshot({ clip: layout.clip, scale: 'css', style })).toString('base64')
  const painted = await capture()
  const blank = await capture(hideTextPaint(selector))
  const fixture = '/src/render/sprite.browser-fixture.ts'
  const reference = await bonus.evaluateHandle(async (element, fixture) => {
    const { mountTextReference } = await import(/* @vite-ignore */ fixture) as typeof import('../render/sprite.browser-fixture')
    return mountTextReference(element as HTMLElement)
  }, fixture)
  try {
    await reference.evaluate((surface) => surface.showPopover())
    const full = (await reference.screenshot({ scale: 'css' })).toString('base64')
    await game.evaluate(async ({ fixture, painted, blank, full, label }) => {
      const { decodeScreenshot, expectFullTextPaint, paintDifference } =
        await import(/* @vite-ignore */ fixture) as typeof import('../render/sprite.browser-fixture')
      const [visible, hidden, reference] = await Promise.all([
        decodeScreenshot(painted), decodeScreenshot(blank), decodeScreenshot(full),
      ])
      expectFullTextPaint(paintDifference(visible, hidden), reference, label)
    }, { fixture, painted, blank, full, label: layout.label })
  } finally {
    await reference.evaluate((surface) => surface.remove())
  }
  return layout.text
}

export async function upgradeSavedStars(context: BrowserCommandContext, viewport: ViewportSize, stars: SaveData['stars']) {
  return inGame(context, async (phone, app) => {
    const game = await phone.newPage()
    await seedLocalSave(game, app, {
      version: 1, progress: { current: 'ch1-04' }, stars, settings: {},
    })
    await game.goto(app.href)
    const before = await picker(game)
    const rightAngle = /^Right Angle\b/
    await openLevel(game, rightAngle)
    await game.locator('#playfield .board:focus').waitFor()
    await assertBonusLine(game, 'Right Angle Edit bonus')
    await run(game, 'win', { x: 1, y: 3 })
    await game.waitForFunction(() => JSON.parse(localStorage.getItem('reward-hacker:save') ?? 'null')?.stars['ch1-04'] === 3)
    await game.locator('#next:focus').waitFor()
    const result = await game.evaluate(() => {
      const stars = document.getElementById('stars-earned')!
      const focus = document.activeElement!
      const focusBounds = focus.getBoundingClientRect()
      return {
        stars: stars.textContent,
        label: stars.getAttribute('aria-label'),
        focus: focus.id,
        // Chromium snaps scroll offsets to whole pixels.
        focusInView: focusBounds.left >= 0 && focusBounds.right <= innerWidth &&
          focusBounds.top >= 0 && Math.round(focusBounds.bottom) <= innerHeight,
      }
    })
    const bonus = await assertBonusLine(game, 'Right Angle Result bonus')
    const teaser = await game.locator('#teaser').getAttribute('hidden') === null
      ? (await assertPaintedText(game, '#teaser', 'Right Angle chapter teaser')).text : null
    const next = await assertPaintedText(game, '#next', 'Right Angle Next level label')
    await assertStarPaint(game, game.locator('#stars-earned'), 'Right Angle Result stars')

    await game.reload()
    const reloaded = await picker(game)
    const savedStars = game.locator('#levels').getByRole('button', { name: rightAngle }).getByRole('img')
    await savedStars.scrollIntoViewIfNeeded()
    await assertStarPaint(game, savedStars, 'Right Angle reloaded Levels stars')
    return {
      before,
      result: { ...result, bonus, teaser, nextLabel: next.text },
      reloaded: { ...reloaded, label: await savedStars.getAttribute('aria-label') },
    }
  }, viewport)
}

export async function recoverLocalProgress(context: BrowserCommandContext) {
  return inGame(context, async (phone, app) => {
    const game = await phone.newPage()
    await seedLocalSave(game, app, {
      version: 1, progress: { current: 'ch1-03' }, stars: { 'ch1-01': 3, 'ch1-02': 1 }, settings: { sound: false },
    })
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
    checkShippedLevels(campaignMaximum: number): ReturnType<typeof checkShippedLevels>
    chooseRobotSkin(campaignMaximum: number, artwork: SkinArtwork): ReturnType<typeof chooseRobotSkin>
    playChapterProgression(): ReturnType<typeof playChapterProgression>
    playInTwoTabs(laterWins: SaveData['stars'], expectedStars: string): ReturnType<typeof playInTwoTabs>
    upgradeSavedStars(viewport: ViewportSize, stars: SaveData['stars']): ReturnType<typeof upgradeSavedStars>
    recoverLocalProgress(): ReturnType<typeof recoverLocalProgress>
    recoverAfterWriteFailure(failure: WriteFailure): ReturnType<typeof recoverAfterWriteFailure>
  }
}
