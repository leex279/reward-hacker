import type {} from '@vitest/browser-playwright'
import type { BrowserCommandContext } from 'vitest/node'

type Viewport = { width: number; height: number }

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
    viewportHeight: innerHeight,
    scrollY,
  }
}

export async function measureResultLayout({ context, page }: BrowserCommandContext, viewport: Viewport) {
  const desktop = await context.browser()!.newContext({ viewport, reducedMotion: 'reduce' })
  try {
    const game = await desktop.newPage()
    await game.goto(new URL('/index.html', page.url()).href)
    const step = game.locator('#step')
    const result = game.locator('#result')
    await step.waitFor({ timeout: 3000 })
    await result.waitFor({ state: 'hidden', timeout: 3000 })
    const before = await game.evaluate(readLayout)

    for (let tick = 0; tick < 20 && !(await result.isVisible()); tick += 1) {
      await step.click({ timeout: 3000 })
    }
    await result.waitFor({ timeout: 3000 })
    const after = await game.evaluate(readLayout)
    const resultBottom = await result.evaluate((card) => card.getBoundingClientRect().bottom)
    return { before, after, resultBottom }
  } finally {
    await desktop.close()
  }
}

declare module 'vitest/browser' {
  interface BrowserCommands {
    measureResultLayout(viewport: Viewport): Promise<Awaited<ReturnType<typeof measureResultLayout>>>
  }
}
