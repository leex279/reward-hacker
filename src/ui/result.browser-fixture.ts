import type {} from '@vitest/browser-playwright'
import type { BrowserCommandContext } from 'vitest/node'
import { readBoardLayout } from '../render/board.browser-fixture'
import type { SaveData } from '../save/save'
import type { Placement } from '../sim/level'
import { seedLocalSave } from './progression.browser-fixture'

type Viewport = { width: number; height: number }
type Scenario = { name: string; placements: readonly Placement[]; ticks: number; save: SaveData }

function readLayout() {
  function bounds(selector: string) {
    const { x, y, width, height } = document.querySelector(selector)!.getBoundingClientRect()
    return { x, y, width, height }
  }

  return {
    board: bounds('#playfield .board'),
    actions: bounds('#play-actions'),
    speed: bounds('#speed'),
    mute: bounds('#mute'),
    scrollX,
    scrollY,
  }
}

export async function measureResultLayout({ context, page }: BrowserCommandContext, viewport: Viewport, scenario: Scenario) {
  const { name, placements, ticks, save } = scenario
  const desktop = await context.browser()!.newContext({ viewport, reducedMotion: 'reduce' })
  try {
    const game = await desktop.newPage()
    const app = new URL('/index.html', page.url())
    await seedLocalSave(game, app, save)
    await game.goto(app.href)
    await game.locator('.level-entry').filter({ has: game.getByText(name, { exact: true }) }).click({ timeout: 3000 })
    for (const { tile, x, y } of placements) {
      await game.locator('#tray').getByRole('button', { name: new RegExp(`^${tile},`) }).click({ timeout: 3000 })
      await game.locator(`.cell[data-x="${x}"][data-y="${y}"]`).click({ timeout: 3000 })
    }

    const step = game.locator('#step')
    for (let tick = 1; tick < ticks; tick += 1) {
      await step.click({ timeout: 3000 })
    }
    const before = await game.evaluate(readLayout)
    await step.click({ timeout: 3000 })
    await game.waitForFunction(() => document.getElementById('result')!.checkVisibility({
      opacityProperty: true, visibilityProperty: true,
    }), undefined, { timeout: 3000 })
    const after = await game.evaluate(readLayout)
    const result = (await game.locator('#result').boundingBox())!
    const { cellBounds } = await game.locator('#playfield .board').evaluate(readBoardLayout)
    const pageWidth = await game.evaluate(() => {
      const { paddingLeft, paddingRight } = getComputedStyle(document.body)
      return innerWidth - parseFloat(paddingLeft) - parseFloat(paddingRight)
    })
    return { before, after, result, cellBounds, pageWidth }
  } finally {
    await desktop.close()
  }
}

declare module 'vitest/browser' {
  interface BrowserCommands {
    measureResultLayout(viewport: Viewport, scenario: Scenario): Promise<Awaited<ReturnType<typeof measureResultLayout>>>
  }
}
