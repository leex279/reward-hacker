import type {} from '@vitest/browser-playwright'
import type { BrowserCommandContext } from 'vitest/node'

export function boardFixture(width: number, height: number) {
  const floor = '.'.repeat(width - 1)
  const rows = [`R${floor}`, ...Array<string>(height - 2).fill('.'.repeat(width)), `${floor}F`]
  return { id: 'grid', name: 'Grid', caption: 'Reach the flag.', rows, tray: { cookie: 1 }, par: 0 }
}

export function readBoardLayout(board: Element) {
  const { gridTemplateColumns, gridTemplateRows } = getComputedStyle(board)
  const cellBounds = Array.from(board.querySelectorAll('.cell'), (cell) => {
    const { left, top, right, width, height } = cell.getBoundingClientRect()
    return { left, top, right, width, height }
  })
  const { clientWidth, scrollWidth } = document.documentElement
  const swatch = new OffscreenCanvas(1, 1).getContext('2d')!
  swatch.fillStyle = '#fff'
  swatch.fillRect(0, 0, 1, 1)
  const surfaceLightness = [document.body, board, board.querySelector('.cell')!].map((surface) => {
    swatch.fillStyle = getComputedStyle(surface).backgroundColor
    swatch.fillRect(0, 0, 1, 1)
    const [red, green, blue] = swatch.getImageData(0, 0, 1, 1).data
    return (0.2126 * red! + 0.7152 * green! + 0.0722 * blue!) / 255
  })
  return {
    gridTemplateColumns,
    gridTemplateRows,
    cellBounds,
    clientWidth,
    scrollWidth,
    visualWidth: window.visualViewport?.width,
    surfaceLightness,
  }
}

type Fixture = ReturnType<typeof boardFixture>
type Viewport = { width: number; height: number }

export async function measureMobileBoard(
  { context, page }: BrowserCommandContext,
  fixture: Fixture,
  viewport: Viewport,
) {
  const phone = await context.browser()!.newContext({ isMobile: true, hasTouch: true, viewport })
  try {
    const game = await phone.newPage()
    const app = new URL('/index.html', page.url())
    const level = new URL('/config/levels/ch1-01.json', app)
    // Vite serves JSON imports as JavaScript modules.
    await game.route(
      (url) => url.origin === level.origin && url.pathname === level.pathname,
      (route) => route.fulfill({ contentType: 'text/javascript', body: `export default ${JSON.stringify(fixture)}` }),
    )
    await game.goto(app.href)
    await game.locator('#tray .tray-tile').waitFor()
    return await game.locator('#playfield .board:visible').evaluate(readBoardLayout)
  } finally {
    await phone.close()
  }
}

declare module 'vitest/browser' {
  interface BrowserCommands {
    measureMobileBoard(fixture: Fixture, viewport: Viewport): Promise<ReturnType<typeof readBoardLayout>>
  }
}
