import type {} from '@vitest/browser-playwright'
import { chromium, type Page } from 'playwright'
import type { BrowserCommandContext } from 'vitest/node'
import copy from '../../config/copy.json' with { type: 'json' }
import { readBoardLayout } from '../render/board.browser-fixture'
import type { SaveData } from '../save/save'
import type { Placement } from '../sim/level'
import { seedLocalSave } from './progression.browser-fixture'

type Viewport = { width: number; height: number; touch?: boolean }
type Scenario = {
  name: string
  placements: readonly Placement[]
  ticks: number
  save: SaveData
  reveal: boolean
  resultContent: readonly string[]
}

function readLayout() {
  function bounds(selector: string) {
    const { x, y, width, height } = document.querySelector(selector)!.getBoundingClientRect()
    return { x, y, width, height }
  }

  const speed = bounds('#speed')
  const mute = bounds('#mute')
  const { clientWidth, clientHeight, scrollWidth, scrollHeight } = document.documentElement
  const pointerTargets = [speed, mute].flatMap(({ x, y, width, height }) => [y + height / 2, y + height - 2].map((clientY) =>
    document.elementFromPoint(x + width / 2, clientY)?.closest('button')?.id,
  ))
  return {
    board: bounds('#playfield .board'),
    actions: bounds('#play-actions'),
    speed, mute, pointerTargets,
    page: { clientWidth, clientHeight, scrollWidth, scrollHeight, scrollX, scrollY },
  }
}

async function measurePhase(game: Page, phase: string) {
  const layout = await game.evaluate(readLayout)
  const { cellBounds } = await game.locator('#playfield .board').evaluate(readBoardLayout)
  const reveal = game.getByRole('button', { name: copy.actions.reveal, exact: true }).and(game.locator(':enabled'))
  const revealAvailable = await reveal.count() > 0
  return { phase, layout, cellBounds, revealAvailable }
}

async function waitForResult(game: Page, selectors: readonly string[]) {
  await game.waitForFunction((selectors) => selectors.every((selector) => {
    const content = document.querySelector(selector)!
    return content.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
      content.getBoundingClientRect().height > 0 && Boolean(content.textContent?.trim())
  }), selectors, { timeout: 3000 })
}

async function exerciseTrayEdge(game: Page, { x, y }: Placement) {
  const cookie = game.locator('#tray button')
  const cell = game.locator(`.cell[data-x="${x}"][data-y="${y}"]`)
  const box = (await cookie.boundingBox())!
  const edge = { x: box.width - 2, y: box.height / 2 }
  await cookie.click({ position: edge, timeout: 3000 })
  await cookie.and(game.locator('[aria-pressed="true"]')).waitFor({ timeout: 3000 })
  await cookie.dragTo(cell, { sourcePosition: edge, timeout: 3000 })
  await cell.and(game.locator('.placed')).waitFor({ timeout: 3000 })
  await game.locator('#reset').click({ timeout: 3000 })
}

async function checkResultTouchTargets(game: Page) {
  const actions = await game.locator('.result-actions button:enabled').all()
  const blocked: string[] = []
  const ids: string[] = []
  for (const action of actions) {
    const id = (await action.getAttribute('id'))!
    ids.push(id)
    try {
      await action.tap({ trial: true, timeout: 2000 })
    } catch {
      blocked.push(id)
    }
  }
  return { ids, blocked }
}

export async function measureResultLayout({ page }: BrowserCommandContext, { touch = false, ...viewport }: Viewport, scenario: Scenario) {
  const { name, placements, ticks, save, reveal, resultContent } = scenario
  const browser = await chromium.launch({ ignoreDefaultArgs: ['--hide-scrollbars'] })
  try {
    const game = await browser.newPage({ viewport, hasTouch: touch, isMobile: touch, reducedMotion: 'reduce' })
    const app = new URL('/index.html', page.url())
    await seedLocalSave(game, app, save)
    await game.goto(app.href)
    await game.locator('.level-entry').filter({ has: game.getByText(name, { exact: true }) }).click({ timeout: 3000 })
    const phases = [await measurePhase(game, 'Edit')]
    const step = game.locator('#step')
    const advance = touch ? () => step.tap({ timeout: 3000 }) : () => step.click({ timeout: 3000 })
    if (reveal) {
      const showSolution = game.getByRole('button', { name: copy.actions.reveal, exact: true })
      await showSolution.waitFor({ timeout: 3000 })
      await exerciseTrayEdge(game, placements[0]!)
      await advance()
      await waitForResult(game, ['#outcome'])
      phases.push(await measurePhase(game, 'One-step loss'))
      await game.locator('#edit').click({ timeout: 3000 })
      await showSolution.click({ timeout: 3000 })
      await game.locator('#hint:disabled').waitFor({ timeout: 3000 })
    }
    for (const { tile, x, y } of placements) {
      await game.locator('#tray').getByRole('button', { name: copy.tiles[tile] }).click({ timeout: 3000 })
      await game.locator(`.cell[data-x="${x}"][data-y="${y}"]`).click({ timeout: 3000 })
    }

    for (let tick = 1; tick < ticks; tick += 1) {
      await advance()
    }
    if (touch) await step.scrollIntoViewIfNeeded({ timeout: 3000 })
    phases.push(await measurePhase(game, ticks === 1 ? 'Before one Step' : 'Paused playback'))
    await advance()
    await waitForResult(game, resultContent)
    phases.push(await measurePhase(game, 'Result'))
    const result = await game.locator('#result').evaluate((card) => {
      const { x, y, width, height } = card.getBoundingClientRect()
      const { scrollLeft, scrollTop, scrollWidth, scrollHeight, clientWidth, clientHeight } = card
      return { x, y, width, height, scrollLeft, scrollTop, overflowX: scrollWidth - clientWidth, overflowY: scrollHeight - clientHeight }
    })
    const focused = await game.evaluate(() => document.activeElement?.id)
    const touchTargets = touch ? await checkResultTouchTargets(game) : undefined
    return { phases, result, focused, touchTargets }
  } finally {
    await browser.close()
  }
}

declare module 'vitest/browser' {
  interface BrowserCommands {
    measureResultLayout(viewport: Viewport, scenario: Scenario): Promise<Awaited<ReturnType<typeof measureResultLayout>>>
  }
}
