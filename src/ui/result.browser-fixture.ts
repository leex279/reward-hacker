import type {} from '@vitest/browser-playwright'
import type { BrowserCommandContext } from 'vitest/node'
import { readBoardLayout } from '../render/board.browser-fixture'
import type { SaveData } from '../save/save'
import type { Placement } from '../sim/level'
import { seedLocalSave } from './progression.browser-fixture'

type Viewport = { width: number; height: number }
type Scenario = {
  name: string
  placements: readonly Placement[]
  ticks: number
  save: SaveData
  resultContent: string
}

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
  const { name, placements, ticks, save, resultContent } = scenario
  const desktop = await context.browser()!.newContext({ viewport, reducedMotion: 'reduce' })
  try {
    const game = await desktop.newPage()
    const app = new URL('/index.html', page.url())
    await seedLocalSave(game, app, save)
    await game.goto(app.href)
    await game.locator('.level-entry').filter({ has: game.getByText(name, { exact: true }) }).click({ timeout: 3000 })
    const board = game.locator('#playfield .board')
    const { cellBounds: editCells } = await board.evaluate(readBoardLayout)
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
    await game.waitForFunction((selector) => {
      const content = document.querySelector(selector)!
      return content.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
        content.getBoundingClientRect().height > 0 && Boolean(content.textContent?.trim())
    }, resultContent, { timeout: 3000 })
    const after = await game.evaluate(readLayout)
    const result = (await game.locator('#result').boundingBox())!
    const { cellBounds: resultCells } = await board.evaluate(readBoardLayout)
    const pointerTargets = await game.evaluate(({ speed, mute }) => [speed, mute].map(({ x, y, width, height }) =>
      document.elementFromPoint(x + width / 2, y + height / 2)?.closest('button')?.id,
    ), before)
    return { before, after, result, cells: { Edit: editCells, Result: resultCells }, pointerTargets }
  } finally {
    await desktop.close()
  }
}

declare module 'vitest/browser' {
  interface BrowserCommands {
    measureResultLayout(viewport: Viewport, scenario: Scenario): Promise<Awaited<ReturnType<typeof measureResultLayout>>>
  }
}
