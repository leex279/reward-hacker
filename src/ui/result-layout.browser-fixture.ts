import type {} from '@vitest/browser-playwright'
import { chromium, type Page } from 'playwright'
import type { BrowserCommandContext } from 'vitest/node'
import copy from '../../config/copy.json' with { type: 'json' }
import tuning from '../../config/tuning.json' with { type: 'json' }
import { readBoardLayout } from '../render/board.browser-fixture'
import type { SaveData } from '../save/save'
import type { Placement } from '../sim/level'
import { assertTextLayout, seedLocalSave } from './progression.browser-fixture'

type Viewport = { width: number; height: number }
type Scenario = {
  name: string
  placements: readonly Placement[]
  ticks: number
  save?: SaveData
  reveal: boolean
  resultContent: readonly string[]
  fontScale?: number
  motion?: 'reduce' | 'no-preference'
}

function watchLayout(resultWithinMs?: number) {
  function bounds(selector: string) {
    const { x, y, width, height } = document.querySelector(selector)!.getBoundingClientRect()
    return { x, y, width, height }
  }

  function read() {
    const speed = bounds('#speed')
    const mute = bounds('#mute')
    const { clientWidth, clientHeight, scrollWidth, scrollHeight } = document.documentElement
    const pointerTargets = [speed, mute].flatMap(({ x, y, width, height }) => [
      document.elementFromPoint(x + width / 2, y + height / 2)?.closest('button')?.id,
      document.elementFromPoint(x + width / 4, y + height - 2)?.closest('button')?.id,
    ])
    return {
      board: bounds('#playfield .board'),
      actions: bounds('#play-actions'),
      speed, mute, pointerTargets,
      page: { clientWidth, clientHeight, scrollWidth, scrollHeight, scrollX, scrollY },
    }
  }

  if (resultWithinMs === undefined) return { snapshot: read() }

  const snapshot = new Promise<ReturnType<typeof read> | undefined>((resolve) => {
    // Intersection delivery follows layout and ResizeObserver callbacks for the visible frame.
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.intersectionRect.height || !entry.intersectionRect.width) return
      window.clearTimeout(timeout)
      observer.disconnect()
      resolve(read())
    })
    const timeout = window.setTimeout(() => {
      observer.disconnect()
      resolve(undefined)
    }, resultWithinMs)
    observer.observe(document.querySelector('#result')!)
  })
  return { snapshot }
}

async function measurePhase(game: Page, phase: string, firstFrame?: { withinMs: number; play: () => Promise<void> }) {
  const probe = await game.evaluateHandle(watchLayout, firstFrame?.withinMs)
  try {
    await firstFrame?.play()
    const layout = await probe.evaluate(({ snapshot }) => snapshot)
    if (layout === undefined) throw new Error(`${phase} did not enter the viewport`)
    const { cellBounds } = await game.locator('#playfield .board').evaluate(readBoardLayout)
    return { phase, layout, cellBounds }
  } finally {
    await probe.dispose()
  }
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

export async function measureResultLayout({ page }: BrowserCommandContext, viewport: Viewport, scenario: Scenario) {
  const { name, placements, ticks, save, reveal, resultContent, fontScale = 1, motion = 'reduce' } = scenario
  const desktop = await chromium.launch({ ignoreDefaultArgs: ['--hide-scrollbars'] })
  try {
    const game = await desktop.newPage({ viewport, reducedMotion: motion })
    const app = new URL('/index.html', page.url())
    if (save) await seedLocalSave(game, app, save)
    await game.goto(app.href)
    if (fontScale !== 1) {
      await game.addStyleTag({ content: `html { font-size: ${fontScale * 100}% }` })
    }
    if (save) {
      await game.locator('.level-entry').filter({ has: game.getByText(name, { exact: true }) }).click({ timeout: 3000 })
    }
    const run = game.locator('#run')
    await run.waitFor({ timeout: 3000 })
    const phases = [await measurePhase(game, 'Edit')]
    const step = game.locator('#step')
    if (reveal) {
      const showSolution = game.getByRole('button', { name: copy.actions.reveal, exact: true })
      await showSolution.waitFor({ timeout: 3000 })
      await exerciseTrayEdge(game, placements[0]!)
      await step.click({ timeout: 3000 })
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
      await step.click({ timeout: 3000 })
    }
    phases.push(await measurePhase(game, 'Paused playback'))
    if (motion === 'no-preference') {
      phases.push(await measurePhase(game, 'Step Result first frame', {
        withinMs: 5000,
        play: () => step.click({ timeout: 3000 }),
      }))
    } else {
      await step.click({ timeout: 3000 })
    }
    await waitForResult(game, resultContent)
    phases.push(await measurePhase(game, 'Result'))
    const result = await game.locator('#result').evaluate((card) => {
      const { x, y, width, height } = card.getBoundingClientRect()
      const { scrollLeft, scrollTop, scrollWidth, scrollHeight, clientWidth, clientHeight } = card.querySelector('.result-details')!
      return {
        x, y, width, height, scrollLeft, scrollTop,
        overflowX: scrollWidth - clientWidth, overflowY: scrollHeight - clientHeight,
      }
    })
    if (fontScale !== 1) {
      const focused = game.locator('#next:focus, #result-levels:focus')
      await focused.waitFor({ timeout: 3000 })
      await assertTextLayout(focused, 'Focused result action')
      for (const selector of ['#outcome', '#stars-earned', '#explanation']) {
        await assertTextLayout(game.locator(selector), `Result ${selector}`)
      }
      for (const action of await game.locator('.result-actions button:visible:enabled').all()) {
        await action.click({ trial: true, timeout: 3000 })
      }
    }
    if (motion === 'no-preference') {
      await game.locator('#edit').click({ timeout: 3000 })
      phases.push(await measurePhase(game, 'Run Result first frame', {
        withinMs: ticks * tuning.tickMs + 5000,
        play: async () => {
          await run.click({ timeout: 3000 })
          phases.push(await measurePhase(game, 'Timed playback'))
        },
      }))
    }
    return { phases, result }
  } finally {
    await desktop.close()
  }
}

declare module 'vitest/browser' {
  interface BrowserCommands {
    measureResultLayout(viewport: Viewport, scenario: Scenario): Promise<Awaited<ReturnType<typeof measureResultLayout>>>
  }
}
