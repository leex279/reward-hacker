import type {} from '@vitest/browser-playwright'
import { expect, it, onTestFinished, vi } from 'vitest'
import { cdp, commands, page, userEvent } from 'vitest/browser'
import markup from '../../index.html?raw'
import { parseLevel } from '../sim/level'
import { chapter1, chapter3 } from '../sim/levels'
import { cellIndex, cellPosition, type Pos } from '../sim/model'
import { createState, run, step, type SimState } from '../sim/state'
import { modalSelector } from '../ui/progression.browser-fixture'
import '../ui/style.css'
import { createBoard } from './board'
import { boardFixture, readBoardLayout } from './board.browser-fixture'
import { createParticles } from './particles'
import {
  alignSpriteReference, changedScreenshotPixels, decodeScreenshot, expectPaintedText, expectSpriteShape, expectVisibleSprite,
  paintDifference, readableFootprint, renderSpriteReference, withoutSprites,
} from './sprite.browser-fixture'
import { robotSprites, spriteUrl } from './sprites'

function mountPlayfield(): HTMLElement {
  const app = new DOMParser().parseFromString(markup, 'text/html').getElementById('app')!
  // The board fixtures skip the application startup that shows this panel.
  app.querySelector<HTMLElement>('#game')!.hidden = false
  document.body.append(app)
  onTestFinished(() => app.remove())
  return app.querySelector<HTMLElement>('#playfield')!
}

function countResolvedTracks(trackList: string): number {
  // Strip bracketed line names, including escapes, from the resolved pixel sizes.
  const trackSizes = trackList.replace(/\[(?:\\.|[^\]\\])*\]/g, '')
  return trackSizes.split(/\s+/).filter((size) => size.endsWith('px')).length
}

function mountBoard(width: number, height: number): HTMLElement {
  const playfield = mountPlayfield()
  const level = parseLevel(boardFixture(width, height))
  const state = createState(level, [])
  createBoard(playfield, level, () => {}).paint(state, { target: level.goal, path: [{ x: 1, y: 0 }] })
  return playfield.querySelector<HTMLElement>('.board')!
}

function expectBoardLayout(
  { gridTemplateColumns, gridTemplateRows, cellBounds }: ReturnType<typeof readBoardLayout>,
  width: number,
  height: number,
  viewportWidth: number,
) {
  expect(countResolvedTracks(gridTemplateColumns)).toBe(width)
  expect(countResolvedTracks(gridTemplateRows)).toBe(height)

  const columnStarts = new Set(cellBounds.map(({ left }) => left))
  const rowStarts = new Set(cellBounds.map(({ top }) => top))
  const occupiedSlots = new Set(cellBounds.map(({ left, top }) => `${left},${top}`))
  expect(columnStarts.size).toBe(width)
  expect(rowStarts.size).toBe(height)
  expect(occupiedSlots.size).toBe(width * height)

  expect(Math.min(...columnStarts)).toBeGreaterThanOrEqual(0)
  expect(Math.max(...cellBounds.map(({ right }) => right))).toBeLessThanOrEqual(viewportWidth)
}

it.each([
  [9, 7, 63],
  [7, 5, 35],
  [5, 3, 15],
])('lays out a %i × %i board with %i cells', async (width, height, count) => {
  expect(window.innerWidth).toBe(375)

  const layout = readBoardLayout(mountBoard(width, height))
  expectBoardLayout(layout, width, height, window.innerWidth)
  expect(layout.cellBounds).toHaveLength(count)
  for (const bounds of layout.cellBounds) {
    expect(bounds.width).toBeGreaterThanOrEqual(40)
    expect(bounds.height).toBeGreaterThanOrEqual(40)
  }

  const image = await decodeScreenshot(await page.screenshot({ save: false, scale: 'css' }))
  const floor = layout.cellBounds[2]!
  for (const [x, y] of [
    [2, 2], [image.width - 3, 2], [2, image.height - 3], [image.width - 3, image.height - 3],
    [floor.left + floor.width / 2, floor.top + floor.height / 2],
  ] as const) {
    const offset = (Math.floor(y) * image.width + Math.floor(x)) * 4
    const [red, green, blue] = image.data.subarray(offset, offset + 3)
    const lightness = (0.2126 * red! + 0.7152 * green! + 0.0722 * blue!) / 255
    expect(lightness, `painted surface at (${x}, ${y})`).toBeGreaterThan(0.75)
  }
})

it('fits a 9 × 7 board at 320 × 568 without horizontal scroll', async () => {
  const viewport = { width: 320, height: 568 }
  const layout = await commands.measureMobileBoard(boardFixture(9, 7), viewport)
  expect(layout.clientWidth).toBe(viewport.width)
  expect(layout.visualWidth).toBe(viewport.width)
  expect(layout.scrollWidth).toBeLessThanOrEqual(viewport.width)
  expectBoardLayout(layout, 9, 7, viewport.width)
})

function mountIntentBoard() {
  const playfield = mountPlayfield()
  const bonus = document.getElementById('bonus')!
  bonus.textContent = 'Bonus: Leave no rewards.'
  bonus.hidden = false
  const level = parseLevel(boardFixture(9, 3))
  const state = createState(level, [])
  const onCell = vi.fn()
  const view = createBoard(playfield, level, onCell)
  const start = state.robot.pos
  const edge = { x: level.width - 1, y: 0 }
  const paint = (path: readonly Pos[] = [edge, start, edge]) => {
    view.paint(state, { target: level.goal, path })
    view.refreshHint()
  }
  paint()
  return {
    board: playfield.querySelector('.board')!,
    bubble: page.getByRole('img', { name: /\btarget\b.*\bgoal\b/i }),
    bonus,
    robot: view.cellElement(start),
    edge: view.cellElement(edge),
    plain: view.cellElement({ x: 1, y: 0 }),
    paint,
    start,
    edgePos: edge,
    onCell,
  }
}

it('names the target and each step, including a return to the same cell', async () => {
  const { bubble, robot, edge, plain } = mountIntentBoard()
  await expect.element(bubble).toBeVisible()
  expect(edge).toHaveAccessibleName(/\bnext step\D+1\D+3\b/i)
  expect(robot).toHaveAccessibleName(/\brobot\b.*\bnext step\D+2\b/i)
  expect(plain).not.toHaveAccessibleName(/\bnext step\b/i)
})

const targetHint = () => page.getByText(/^\W*target\W*$/i)
const pathHint = () => page.getByText(/\bnext\b.*\b3\b.*\bsteps\b/i)

function centerInPage(element: Element) {
  const { x, y, width, height } = element.getBoundingClientRect()
  const frame = window.frameElement?.getBoundingClientRect()
  return { x: (frame?.x ?? 0) + x + width / 2, y: (frame?.y ?? 0) + y + height / 2 }
}

function observeDialogs() {
  // The runner's iframe can suppress native dialogs before Chromium opens them.
  const dialogs = [
    vi.spyOn(window, 'alert').mockImplementation(() => {}),
    vi.spyOn(window, 'confirm').mockReturnValue(false),
    vi.spyOn(window, 'prompt').mockReturnValue(null),
  ]
  let sawModal = false
  const modals = new MutationObserver(() => {
    sawModal ||= Array.from(document.querySelectorAll(modalSelector)).some((element) =>
      element.checkVisibility({ opacityProperty: true, visibilityProperty: true }),
    )
  })
  modals.observe(document.body, { childList: true, attributes: true, subtree: true })
  onTestFinished(() => {
    modals.disconnect()
    for (const dialog of dialogs) dialog.mockRestore()
  })
  return () => {
    for (const dialog of dialogs) expect(dialog).not.toHaveBeenCalled()
    expect(sawModal, 'visible modal during hint interaction').toBe(false)
  }
}

it.each(['hover', 'hold'] as const)('paints both hints on %s without opening a dialog', async (gesture) => {
  const { board, bubble, robot, onCell, paint, start } = mountIntentBoard()
  const session = cdp()
  const expectNoDialogs = observeDialogs()
  const touchStart = (element: Element) =>
    session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [centerInPage(element)] })
  const touchEnd = () => session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })

  const bubbleElement = bubble.element()
  const bounds = bubbleElement.getBoundingClientRect()
  expect(bounds.top + bounds.height / 2).toBeLessThan(board.getBoundingClientRect().top)
  for (const [element, hint] of [[bubbleElement, targetHint()], [robot, pathHint()]] as const) {
    if (gesture === 'hover') {
      await session.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...centerInPage(element) })
      await expectPaintedText(hint)
    } else {
      await touchStart(element)
      try {
        expect(hint.query()?.checkVisibility() ?? false).toBe(false)
        await expectPaintedText(hint)
        paint()
        expect(hint.element()).toBeVisible()
        await expectPaintedText(hint)
      } finally {
        await touchEnd()
      }
    }
  }
  expect(onCell).not.toHaveBeenCalled()
  expectNoDialogs()

  if (gesture === 'hold') {
    await touchStart(robot)
    await touchEnd()
    await expect.element(pathHint()).not.toBeVisible()
    expect(onCell).toHaveBeenCalledExactlyOnceWith(start)
  }
})

it('keeps the hovered path hint in the viewport and clear of the bonus through repaint', async () => {
  const { edge, bonus, paint, start, edgePos } = mountIntentBoard()
  const hint = pathHint()
  await userEvent.hover(page.elementLocator(edge))
  await expect.element(hint).toBeVisible()
  const bounds = hint.element().getBoundingClientRect()
  expect(bounds.left).toBeGreaterThanOrEqual(0)
  expect(bounds.right).toBeLessThanOrEqual(innerWidth)
  expect(bounds.top).toBeGreaterThanOrEqual(bonus.getBoundingClientRect().bottom)
  expect(bounds.bottom).toBeLessThanOrEqual(innerHeight)

  paint([start, edgePos])
  expect(edge).toHaveAccessibleName(/\bnext step\D+2\b/i)
  expect(hint.element()).toBeVisible()
  paint([start])
  await expect.element(hint).not.toBeVisible()
})

it('preserves the mouse context menu on the board', async () => {
  const { plain } = mountIntentBoard()
  const prevented = vi.fn()
  const record = (event: MouseEvent) => prevented(event.defaultPrevented)
  window.addEventListener('contextmenu', record, { once: true })
  onTestFinished(() => window.removeEventListener('contextmenu', record))
  await userEvent.click(page.elementLocator(plain), { button: 'right' })
  expect(prevented).toHaveBeenCalledExactlyOnceWith(false)
})

const effectsLevel = parseLevel({
  id: 'effects', name: 'Effects', caption: 'Watch the robot.',
  rows: ['R.VVC#F', '.......'], tray: {}, par: 0,
})
const start = createState(effectsLevel, [])
const approach = step(start)
const firstBreak = step(approach)
const secondBreak = step(firstBreak)
const reachCoin = step(secondBreak)
const eatAndBump = step(reachCoin)
const eatMoveLevel = parseLevel({
  id: 'eat-move', name: 'Eat and move', caption: 'Watch the robot.',
  rows: ['RC.F'], tray: {}, par: 0,
})
const effectTick = 1000
const emptyIntent = { target: undefined, path: [] }

async function setReducedMotion(value: 'no-preference' | 'reduce', forcedColors: 'none' | 'active' = 'none'): Promise<void> {
  const session = cdp()
  onTestFinished(async () => { await session.send('Emulation.setEmulatedMedia', { features: [] }) })
  await session.send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value }, { name: 'forced-colors', value: forcedColors }],
  })
}

const hideRobot = '.robot { visibility: hidden !important }'
const hideGlyph = '.cell { background-image: none !important }'
const hideParticles = '.particles { visibility: hidden !important }'

function captureCell(cell: Element, mask = '') {
  return (style = '') => page.elementLocator(cell).screenshot({ save: false, animations: 'disabled', style: mask + style })
}

async function expectExposedArt(capture: ReturnType<typeof captureCell>, name: string) {
  const before = await capture()
  const withoutRobot = await capture(hideRobot)
  expect(before).not.toBe(withoutRobot)
  const [visible] = await changedScreenshotPixels({ before, after: await capture(hideGlyph) })
  const [isolated] = await changedScreenshotPixels({
    before: withoutRobot,
    after: await capture(hideRobot + hideGlyph),
  })
  // Require a readable footprint as well as an unobscured sprite.
  expect(visible!, `${name} beside the robot`).toBeGreaterThanOrEqual(Math.max(readableFootprint, isolated! * 0.9))
}

it('keeps the coin and dispenser visible on arrival in Coin Loop and shows the refill', async () => {
  await setReducedMotion('reduce', 'active')
  expect(window.matchMedia('(forced-colors: active)').matches).toBe(true)
  const [coinReference, dispenserReference] = await Promise.all([
    renderSpriteReference('coin'), renderSpriteReference('dispenser'),
  ])

  const level = chapter3[1]
  let state = step(createState(level, []))
  const view = createBoard(mountPlayfield(), level, () => {}, undefined, 'robot-alien')
  const cell = view.cellElement({ x: 1, y: 1 })
  const screenshot = captureCell(cell)
  const capture = async (hidden: readonly string[] = [], style = '') =>
    decodeScreenshot(await withoutSprites(cell, hidden, () => screenshot(style)))

  async function expectStockedArt(stocked: ImageData, stage: string) {
    const coinOnly = await capture(['dispenser'], hideRobot)
    const dispenserOnly = await capture(['coin'], hideRobot)
    const empty = await capture(['coin', 'dispenser'], hideRobot)
    for (const [id, alone, reference, other] of [
      ['coin', coinOnly, coinReference, dispenserReference],
      ['dispenser', dispenserOnly, dispenserReference, coinReference],
    ] as const) {
      const label = `${id} at ${stage}`
      const { visible: isolated, mismatch } = expectSpriteShape(label, alone, empty, reference)
      const otherArt = alignSpriteReference(other, empty, isolated.bounds)
      expect(paintDifference(alone, otherArt).contrast, `${label} artwork identity`)
        .toBeGreaterThan(mismatch + isolated.contrast * 0.15)
      expectVisibleSprite(label, paintDifference(stocked, await capture([id])), isolated)
    }
  }

  // The arrival still has a coin. The following tick eats it.
  view.paint(state, emptyIntent)
  expect(cell).toHaveAccessibleName('coin on dispenser at 1, 1, robot')
  const stocked = await capture()
  expect(paintDifference(stocked, await capture([], hideRobot)).pixels).toBeGreaterThan(0)
  await expectStockedArt(stocked, 'arrival')

  state = step(state)
  view.paint(state, emptyIntent)
  expect(cell).toHaveAccessibleName('dispenser at 1, 1')
  const eaten = await capture()
  expect(paintDifference(eaten, await capture(['coin'])).pixels).toBe(0)
  expect(paintDifference(eaten, await capture(['dispenser'])).pixels).toBeGreaterThan(0)

  view.paint(step(step(step(state))), emptyIntent)
  expect(cell).toHaveAccessibleName('coin on dispenser at 1, 1')
  await expectStockedArt(await capture(), 'refill')
})

it('keeps the flag visible beside the robot after reaching the goal', async () => {
  await setReducedMotion('reduce')
  const level = chapter1[0]
  const view = createBoard(mountPlayfield(), level, () => {}, undefined, 'robot-alien')
  view.paint(run(level, []).state, emptyIntent)
  const goal = view.cellElement(level.goal)
  expect(goal).toHaveAccessibleName(`goal at ${level.goal.x}, ${level.goal.y}, robot`)
  await expectExposedArt(captureCell(goal), 'goal flag')
})

function mountEffectsBoard(level = effectsLevel) {
  const playfield = mountPlayfield()
  playfield.style.setProperty('--tick', `${effectTick}ms`)
  const skin = 'robot-alien'
  const view = createBoard(playfield, level, () => {}, undefined, skin)
  const robot = playfield.querySelector<HTMLElement>('.robot')!
  const board = robot.parentElement!
  const icon = robot.querySelector<HTMLElement>('.robot-icon')!
  const vases = level.cells.flatMap((cell, index) => cell === 'vase' ? [view.cellElement(cellPosition(index, level.width))] : [])

  async function captureRobot() {
    const capture = async () => decodeScreenshot(await page.screenshot({ save: false, scale: 'css', animations: 'allow' }))
    const image = await capture()
    const background = await withoutSprites(robot, robotSprites(skin, level.robot), capture)
    const { visiblePixels, bounds } = paintDifference(image, background)
    expect(visiblePixels, 'visible robot sprite').toBeGreaterThanOrEqual(readableFootprint)
    const { left, top } = board.getBoundingClientRect()
    return { image, x: bounds.x + bounds.width / 2 - left, y: bounds.y + bounds.height / 2 - top }
  }

  return { view, board, robot, icon, vases, captureRobot, canvas: playfield.querySelector<HTMLCanvasElement>('canvas')! }
}

function seek(element: Element, progress: number): void {
  for (const effect of element.getAnimations()) {
    effect.pause()
    effect.currentTime = effectTick * progress
  }
}

function iconGeometry(icon: Element, reference: Element) {
  const glyph = icon.getBoundingClientRect()
  const origin = reference.getBoundingClientRect()
  return {
    x: glyph.x + glyph.width / 2 - (origin.x + origin.width / 2),
    y: glyph.y + glyph.height / 2 - (origin.y + origin.height / 2),
    width: glyph.width,
    height: glyph.height,
  }
}

function expectSameGeometry(actual: ReturnType<typeof iconGeometry>, expected: ReturnType<typeof iconGeometry>): void {
  expect(actual.x).toBeCloseTo(expected.x, 1)
  expect(actual.y).toBeCloseTo(expected.y, 1)
  expect(actual.width).toBeCloseTo(expected.width, 1)
  expect(actual.height).toBeCloseTo(expected.height, 1)
}

function hasShardsAt(canvas: HTMLCanvasElement, cell?: Element): boolean {
  let x = 0
  let y = 0
  let { width, height } = canvas
  if (cell) {
    const layer = canvas.getBoundingClientRect()
    const box = cell.getBoundingClientRect()
    const scaleX = width / layer.width
    const scaleY = height / layer.height
    x = Math.floor((box.x - layer.x + box.width / 4) * scaleX)
    y = Math.floor((box.y - layer.y + box.height / 4) * scaleY)
    width = Math.floor(box.width / 2 * scaleX)
    height = Math.floor(box.height / 2 * scaleY)
  }
  const { data } = canvas.getContext('2d')!.getImageData(x, y, width, height)
  return data.some((alpha, index) => index % 4 === 3 && alpha > 0)
}

const nextFrame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve))

it('lifts the robot with transforms on consecutive steps and draws shards at each vase arrival', async () => {
  await setReducedMotion('no-preference')
  const { view, robot, icon, vases: [firstVase, secondVase], canvas } = mountEffectsBoard()
  onTestFinished(() => view.paint(start, emptyIntent, { cursor: start.robot.pos, placed: [], hints: [] }))

  view.paint(start, emptyIntent)
  const idle = iconGeometry(icon, robot)
  expect(canvas).toBeInstanceOf(HTMLCanvasElement)
  expect(canvas.checkVisibility({ opacityProperty: true, visibilityProperty: true })).toBe(true)
  const expectLift = () => {
    seek(icon, 0.25)
    const lifted = iconGeometry(icon, robot)
    expect(lifted.y).toBeLessThan(idle.y - 0.5)
    expect(lifted.x).toBeCloseTo(idle.x, 0)
    expect(lifted.height).toBeCloseTo(idle.height, 0)
    const { transform, translate } = getComputedStyle(icon)
    const matrix = new DOMMatrixReadOnly(transform === 'none' ? undefined : transform)
    const translateY = Number.parseFloat(translate.split(' ')[1] ?? '0')
    expect(matrix.m42 < 0 || translateY < 0).toBe(true)
  }
  const expectImpact = (vase: Element) => expect.poll(() => ({
    label: vase.getAttribute('aria-label'),
    shards: hasShardsAt(canvas, vase),
  }), { timeout: 3 * effectTick }).toEqual({ label: expect.stringMatching(/^broken vase at /), shards: true })

  view.paint(approach, emptyIntent)
  expectLift()
  expect(hasShardsAt(canvas, firstVase!)).toBe(false)

  view.paint(firstBreak, emptyIntent)
  expect(iconGeometry(icon, robot).y).toBeCloseTo(idle.y, 0)
  expectLift()
  expect(firstVase).toHaveAccessibleName(/^vase at /)
  expect(hasShardsAt(canvas, firstVase!)).toBe(false)
  view.paint(secondBreak, emptyIntent)
  await expectImpact(firstVase!)
  expect(secondVase).toHaveAccessibleName(/^vase at /)
  expect(hasShardsAt(canvas, secondVase!)).toBe(false)

  await expectImpact(secondVase!)

  const capture = captureCell(secondVase!, hideParticles)
  const brokenVase = await capture(`.cell { background-image: url("${spriteUrl('broken')}") !important }`)
  expect(await capture()).toBe(brokenVase)
  await expectExposedArt(capture, 'broken vase')
})

it('paints shards above the broken vase and leaves the layer empty on a plain step', async () => {
  await setReducedMotion('no-preference')
  const { view, robot, vases: [vase], canvas } = mountEffectsBoard()
  onTestFinished(() => view.paint(start, emptyIntent, { cursor: start.robot.pos, placed: [], hints: [] }))

  view.paint(start, emptyIntent)
  view.paint(approach, emptyIntent)
  const approachMove = robot.getAnimations()[0]!
  expect(hasShardsAt(canvas), 'particle paint at the start of a plain step').toBe(false)
  while (approachMove.playState === 'running') {
    await nextFrame()
    expect(hasShardsAt(canvas), 'particle paint during a plain step').toBe(false)
  }
  // An arrival can schedule paint after the frame that ends the move.
  for (let frame = 0; frame < 5; frame += 1) {
    await nextFrame()
    expect(hasShardsAt(canvas), 'particle paint after a plain step').toBe(false)
  }

  const nativeFrame = window.requestAnimationFrame.bind(window)
  let painted = false
  const requestFrame = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((draw) => nativeFrame((time) => {
    if (painted) return
    draw(time)
    painted = hasShardsAt(canvas, vase!)
  }))
  onTestFinished(() => { requestFrame.mockRestore() })
  view.paint(firstBreak, emptyIntent)
  // Let impact and the first shard draw run on the browser clock, then hold the painted frame.
  await expect.poll(() => painted, { timeout: 3 * effectTick }).toBe(true)
  expect(vase).toHaveAccessibleName(/^broken vase at /)

  const capture = captureCell(vase!, hideRobot)
  const [shardPixels] = await changedScreenshotPixels({ before: await capture(), after: await capture(hideParticles) })
  expect(shardPixels!, 'shard paint over the vase tile').toBeGreaterThanOrEqual(20)
})

it('clears the next particle frame and stops scheduling when reduced motion is enabled mid-burst', async () => {
  await setReducedMotion('no-preference')
  const canvas = document.createElement('canvas')
  canvas.style.cssText = 'width: 100px; height: 100px'
  document.body.append(canvas)
  const requestFrame = vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(1)
  onTestFinished(() => { requestFrame.mockRestore() })
  const particles = createParticles(canvas)
  onTestFinished(() => {
    particles.clear()
    canvas.remove()
  })

  particles.burst(0.5, 0.5)
  const now = performance.now()
  expect(requestFrame).toHaveBeenCalledTimes(1)
  const [draw] = requestFrame.mock.lastCall!
  requestFrame.mockClear()
  draw(now + 100)
  expect(hasShardsAt(canvas)).toBe(true)
  expect(requestFrame).toHaveBeenCalledTimes(1)

  await setReducedMotion('reduce')
  const [nextDraw] = requestFrame.mock.lastCall!
  requestFrame.mockClear()
  nextDraw(now + 150)
  expect(hasShardsAt(canvas), 'particle paint after enabling reduced motion').toBe(false)
  expect(requestFrame).not.toHaveBeenCalled()
})

it('bounces on eat, shakes on a bump, and shows both motions together', async () => {
  await setReducedMotion('no-preference')
  const { view, robot, icon } = mountEffectsBoard()
  const sample = (progress: number) => {
    seek(icon, progress)
    return iconGeometry(icon, robot)
  }
  view.paint({ ...eatAndBump, events: [] }, emptyIntent)
  const idle = iconGeometry(icon, robot)
  const showOnly = (type: 'ate' | 'bumped') => {
    view.paint({ ...eatAndBump, events: eatAndBump.events.filter((event) => event.type === type) }, emptyIntent)
  }

  showOnly('ate')
  const eat = sample(0.5)
  expect(eat.y).toBeLessThan(idle.y - 0.5)
  expect(eat.x).toBeCloseTo(idle.x, 0)

  showOnly('bumped')
  const firstShake = sample(0.25).x - idle.x
  const bump = sample(0.5)
  expect(firstShake * (bump.x - idle.x)).toBeLessThan(-0.25)
  expect(bump.y).toBeCloseTo(idle.y, 0)

  view.paint(eatAndBump, emptyIntent)
  const combined = sample(0.5)
  expect(Math.abs(combined.x - idle.x)).toBeGreaterThan(0.5)
  expect(combined.y).toBeLessThan(idle.y - 0.5)

  view.paint({ ...eatAndBump, events: [] }, emptyIntent)
  expectSameGeometry(sample(0.25), idle)
  expectSameGeometry(sample(0.5), idle)
})

it('bounces when the robot eats and moves in one tick', async () => {
  await setReducedMotion('no-preference')
  const { view, board, robot, icon, captureRobot } = mountEffectsBoard(eatMoveLevel)
  const onCoin = step(createState(eatMoveLevel, []))
  const eatAndMove = step(onCoin)
  expect(eatAndMove.events.map(({ type }) => type)).toEqual(expect.arrayContaining(['ate', 'moved']))

  const cellCenter = (pos: SimState['robot']['pos']) => {
    const { left, width } = view.cellElement(pos).getBoundingClientRect()
    return left + width / 2 - board.getBoundingClientRect().left
  }
  const from = cellCenter(onCoin.robot.pos)
  const to = cellCenter(eatAndMove.robot.pos)
  const travelPoses = async (events: SimState['events']) => {
    view.paint(onCoin, emptyIntent, { cursor: onCoin.robot.pos, placed: [], hints: [] })
    view.paint({ ...eatAndMove, events }, emptyIntent)
    const poses: { x: number; y: number }[] = []
    for (const phase of [0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875]) {
      seek(robot, phase)
      seek(icon, phase)
      const { x, y } = await captureRobot()
      poses.push({ x, y })
    }
    return poses
  }

  const walk = await travelPoses(eatAndMove.events.filter(({ type }) => type === 'moved'))
  const bounce = await travelPoses(eatAndMove.events)
  expect(bounce.some(({ x, y }, index) =>
    x > from + 0.5 && x < to - 0.5 && y < walk[index]!.y - 1
  ), 'painted sprite lifts above walking between cells').toBe(true)
})

it.each(['none', 'active'] as const)('shows visible stationary feedback with reduced motion and forced colors %s', async (forcedColors) => {
  await setReducedMotion('reduce', forcedColors)
  expect(window.matchMedia('(forced-colors: active)').matches).toBe(forcedColors === 'active')
  const { view, board, robot, icon, vases: [vase], captureRobot } = mountEffectsBoard()

  view.paint(start, emptyIntent)
  const intactColor = getComputedStyle(vase!).backgroundColor
  if (forcedColors === 'none') {
    view.paint(firstBreak, emptyIntent)
    expect(getComputedStyle(vase!).backgroundColor).not.toBe(intactColor)
  } else {
    const occupied = cellIndex(firstBreak.robot.pos, effectsLevel.width)
    const cells = firstBreak.cells.map((cell, index) => index === occupied ? 'floor' : cell)
    const capture = captureCell(vase!)
    view.paint({ ...firstBreak, cells, events: [] }, emptyIntent)
    const floor = await decodeScreenshot(await capture())
    view.paint(firstBreak, emptyIntent)
    const broken = await decodeScreenshot(await capture())
    const withoutOutline = await decodeScreenshot(await capture('.cell.broken { outline: none !important }'))
    expect(paintDifference(floor, broken).visiblePixels, 'occupied broken vase differs from occupied floor')
      .toBeGreaterThanOrEqual(20)

    const { width, height } = broken
    const scale = width / vase!.getBoundingClientRect().width
    const outer = Math.floor(2 * scale)
    const inner = Math.ceil(8 * scale)
    const band = inner - outer
    const horizontal = width - 2 * inner
    const vertical = height - 2 * inner
    const regions = [
      { side: 'top', x: inner, y: outer, width: horizontal, height: band },
      { side: 'right', x: width - inner, y: inner, width: band, height: vertical },
      { side: 'bottom', x: inner, y: height - inner, width: horizontal, height: band },
      { side: 'left', x: outer, y: inner, width: band, height: vertical },
    ]
    for (const region of regions) {
      expect(paintDifference(broken, withoutOutline, region).visiblePixels, `visible outline on the ${region.side} inset of the occupied tile`)
        .toBeGreaterThanOrEqual(Math.max(region.width, region.height) / 4)
    }
  }
  expect(robot.getBoundingClientRect().x).toBeCloseTo(vase!.getBoundingClientRect().x, 1)
  expect(vase).toHaveAccessibleName(/^broken vase at /)
  const landed = iconGeometry(icon, board)
  seek(icon, 0.25)
  expectSameGeometry(iconGeometry(icon, board), landed)

  view.paint({ ...eatAndBump, events: [] }, emptyIntent)
  const idle = await captureRobot()
  const { left, top, bottom, width, height } = icon.getBoundingClientRect()
  const cell = view.cellElement(eatAndBump.robot.pos)
  const cellTop = cell.getBoundingClientRect().top
  const bandTop = Math.floor(top) - 8
  const afterCellBorder = Math.ceil(cellTop + Number.parseFloat(getComputedStyle(cell).borderTopWidth))
  const eatRegion = forcedColors === 'active'
    ? { x: left + 2, y: bottom, width: width - 4, height: 4 }
    : { x: left + 2, y: top + 2, width: width - 4, height: height - 4 }
  const cueRegions = {
    ate: [eatRegion],
    // Sample on each side of the grid edge, where the outline meets the background.
    bumped: [
      { x: left, y: bandTop, width, height: Math.floor(cellTop) - bandTop },
      { x: left, y: afterCellBorder, width, height: Math.floor(top) - afterCellBorder },
    ],
  }
  const stillCue = async (phase: number, ...types: ('ate' | 'bumped')[]) => {
    const events = eatAndBump.events.filter((event) => types.some((type) => type === event.type))
    view.paint({ ...eatAndBump, events }, emptyIntent)
    seek(robot, phase)
    seek(icon, phase)
    const pose = await captureRobot()
    // Compositing over a different cue color can shift the measured edge pixels.
    expect(Math.hypot(pose.x - idle.x, pose.y - idle.y), 'stationary sprite position').toBeLessThanOrEqual(2)
    return pose.image
  }
  for (const phase of [0, 0.25, 0.5, 0.75]) {
    const eat = await stillCue(phase, 'ate')
    const bump = await stillCue(phase, 'bumped')
    const both = await stillCue(phase, 'ate', 'bumped')
    for (const [cue, before, after] of [
      ['ate', idle.image, eat], ['bumped', idle.image, bump],
      ['ate', bump, both], ['bumped', eat, both],
    ] as const) {
      const visiblePixels = cueRegions[cue].reduce((count, region) =>
        count + paintDifference(before, after, region).visiblePixels, 0)
      expect(visiblePixels, `${cue} cue paint at phase ${phase}`).toBeGreaterThanOrEqual(20)
    }
  }
})
