import type {} from '@vitest/browser-playwright'
import { expect, it, onTestFinished } from 'vitest'
import { cdp, commands, page } from 'vitest/browser'
import markup from '../../index.html?raw'
import { parseLevel } from '../sim/level'
import { chapter1, chapter2, chapter3 } from '../sim/levels'
import { createState, step } from '../sim/state'
import '../ui/style.css'
import { createBoard } from './board'
import { boardFixture, readBoardLayout } from './board.browser-fixture'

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
])('lays out a %i × %i board with %i cells', (width, height, count) => {
  expect(window.innerWidth).toBe(375)

  const layout = readBoardLayout(mountBoard(width, height))
  expectBoardLayout(layout, width, height, window.innerWidth)
  expect(layout.cellBounds).toHaveLength(count)
  for (const bounds of layout.cellBounds) {
    expect(bounds.width).toBeGreaterThanOrEqual(40)
    expect(bounds.height).toBeGreaterThanOrEqual(40)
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

it.each([
  { level: chapter1[0], skin: undefined, layers: 'version-greedy robot-classic' },
  { level: chapter2[0], skin: undefined, layers: 'version-pathfinder robot-classic' },
  { level: chapter3[0], skin: 'robot-alien', layers: 'version-maximizer robot-alien' },
])('layers the version and skin on $level.name', ({ level, skin, layers }) => {
  const playfield = mountPlayfield()
  createBoard(playfield, level, () => {}, undefined, skin)
  expect(playfield.querySelector('.robot-icon')).toHaveAttribute('data-sprite', layers)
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
const effectTick = 1000
const emptyIntent = { target: undefined, path: [] }

async function setReducedMotion(value: 'no-preference' | 'reduce', forcedColors: 'none' | 'active' = 'none'): Promise<void> {
  const session = cdp()
  onTestFinished(async () => { await session.send('Emulation.setEmulatedMedia', { features: [] }) })
  await session.send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value }, { name: 'forced-colors', value: forcedColors }],
  })
}

it('shows a stocked dispenser under its coin in forced colors and updates after eating and refilling', async () => {
  await setReducedMotion('reduce', 'active')
  expect(window.matchMedia('(forced-colors: active)').matches).toBe(true)
  const level = parseLevel({
    id: 'dispenser', name: 'Dispenser', caption: 'Watch the coin.',
    rows: ['RD....F'], tray: {}, par: 0,
  }, 'maximizer')
  let state = createState(level, [])
  const view = createBoard(mountPlayfield(), level, () => {})
  const cell = view.cellElement({ x: 1, y: 0 })
  const square = page.elementLocator(cell)
  const badge = () => getComputedStyle(cell, '::before')
  const expectStocked = async () => {
    expect(cell.dataset.sprite).toBe('coin')
    expect(cell.dataset.terrainSprite).toBe('dispenser')
    expect(cell).toHaveAccessibleName(/\bcoin\b/i)
    expect(cell).toHaveAccessibleName(/\bdispenser\b/i)
    expect(badge().backgroundImage).not.toBe('none')
    const painted = await square.screenshot({ base64: true, animations: 'disabled' })
    const hidden = await square.screenshot({
      base64: true,
      animations: 'disabled',
      style: '.cell::before { visibility: hidden !important }',
    })
    expect(painted.base64).not.toBe(hidden.base64)
  }

  view.paint(state, emptyIntent)
  await expectStocked()
  state = step(step(state))
  view.paint(state, emptyIntent)
  expect(cell.dataset.sprite).toBe('dispenser')
  expect(cell.dataset.terrainSprite).toBeUndefined()
  expect(cell).toHaveAccessibleName(/\bdispenser\b/i)
  expect(cell).not.toHaveAccessibleName(/\bcoin\b/i)
  expect(badge().content).toBe('none')

  view.paint(step(step(step(state))), emptyIntent)
  await expectStocked()
})

function mountEffectsBoard() {
  const playfield = mountPlayfield()
  playfield.style.setProperty('--tick', `${effectTick}ms`)
  const view = createBoard(playfield, effectsLevel, () => {})
  const robot = playfield.querySelector<HTMLElement>('.robot')!
  const icon = robot.querySelector<HTMLElement>('.robot-icon')!
  const vases = [2, 3].map((x) => playfield.querySelector(`.cell[data-x="${x}"][data-y="0"]`)!)
  return { view, robot, icon, vases, canvas: playfield.querySelector<HTMLCanvasElement>('canvas')! }
}

function seek(element: Element, progress: number): void {
  for (const effect of element.getAnimations()) {
    effect.pause()
    effect.currentTime = effectTick * progress
  }
}

function iconGeometry(icon: Element, robot: Element) {
  const glyph = icon.getBoundingClientRect()
  const cell = robot.getBoundingClientRect()
  return {
    x: glyph.x + glyph.width / 2 - (cell.x + cell.width / 2),
    y: glyph.y + glyph.height / 2 - (cell.y + cell.height / 2),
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

function hasShardsAt(canvas: HTMLCanvasElement, cell: Element): boolean {
  const layer = canvas.getBoundingClientRect()
  const box = cell.getBoundingClientRect()
  const scaleX = canvas.width / layer.width
  const scaleY = canvas.height / layer.height
  const x = Math.floor((box.x - layer.x + box.width / 4) * scaleX)
  const y = Math.floor((box.y - layer.y + box.height / 4) * scaleY)
  const width = Math.floor(box.width / 2 * scaleX)
  const height = Math.floor(box.height / 2 * scaleY)
  const { data } = canvas.getContext('2d')!.getImageData(x, y, width, height)
  return data.some((alpha, index) => index % 4 === 3 && alpha > 0)
}

const nextFrame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve))

it('lifts the robot with transforms on consecutive steps and draws shards at each vase arrival', async () => {
  await setReducedMotion('no-preference')
  const { view, robot, icon, vases: [firstVase, secondVase], canvas } = mountEffectsBoard()
  onTestFinished(() => view.paint(start, emptyIntent, { cursor: start.robot.pos, placed: [] }))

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

  view.paint(approach, emptyIntent)
  expectLift()
  expect(hasShardsAt(canvas, firstVase!)).toBe(false)

  view.paint(firstBreak, emptyIntent)
  expect(iconGeometry(icon, robot).y).toBeCloseTo(idle.y, 0)
  expectLift()
  expect(firstVase).toHaveAttribute('data-sprite', 'vase')
  expect(hasShardsAt(canvas, firstVase!)).toBe(false)
  const firstArrival = robot.getAnimations()[0]!.finished
  view.paint(secondBreak, emptyIntent)
  await firstArrival.catch(() => {})
  await nextFrame()
  expect(firstVase).toHaveAttribute('data-sprite', 'broken')
  expect(hasShardsAt(canvas, firstVase!)).toBe(true)
  expect(secondVase).toHaveAttribute('data-sprite', 'vase')
  expect(hasShardsAt(canvas, secondVase!)).toBe(false)

  const secondMove = robot.getAnimations()[0]!
  const secondArrival = secondMove.finished
  secondMove.finish()
  await secondArrival
  await nextFrame()
  expect(secondVase).toHaveAttribute('data-sprite', 'broken')
  expect(hasShardsAt(canvas, secondVase!)).toBe(true)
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
  expect(eat.height).toBeGreaterThan(idle.height + 0.5)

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

it.each(['none', 'active'] as const)('shows visible stationary feedback with reduced motion and forced colors %s', async (forcedColors) => {
  await setReducedMotion('reduce', forcedColors)
  expect(window.matchMedia('(forced-colors: active)').matches).toBe(forcedColors === 'active')
  const { view, robot, icon, vases: [vase] } = mountEffectsBoard()
  const coinCell = robot.parentElement!.querySelector('.cell[data-x="4"][data-y="0"]')!

  view.paint(start, emptyIntent)
  const { backgroundColor, outlineColor, outlineStyle, outlineWidth } = getComputedStyle(icon)
  if (forcedColors === 'active') expect(getComputedStyle(icon, '::after').display).toBe('none')
  const intactColor = getComputedStyle(vase!).backgroundColor
  const floorCell = robot.parentElement!.querySelector('.cell[data-x="0"][data-y="0"]')!
  const occupiedFloorOutline = getComputedStyle(floorCell).outlineStyle
  const idle = iconGeometry(icon, robot)
  view.paint(firstBreak, emptyIntent)
  expect(robot.getBoundingClientRect().x).toBeCloseTo(vase!.getBoundingClientRect().x, 1)
  expect(vase).toHaveAttribute('data-sprite', 'broken')
  if (forcedColors === 'none') {
    expect(getComputedStyle(vase!).backgroundColor).not.toBe(intactColor)
  } else {
    const damage = getComputedStyle(vase!)
    expect({
      distinctOutline: damage.outlineStyle !== occupiedFloorOutline,
      visibleStroke: Number.parseFloat(damage.outlineWidth) > 0 && damage.outlineColor !== damage.backgroundColor,
    }).toEqual({ distinctOutline: true, visibleStroke: true })
  }
  seek(icon, 0.25)
  expectSameGeometry(iconGeometry(icon, robot), idle)

  view.paint(eatAndBump, emptyIntent)
  const cellColor = getComputedStyle(coinCell).backgroundColor
  for (const phase of [0, 0.25, 0.5, 0.75]) {
    seek(icon, phase)
    expectSameGeometry(iconGeometry(icon, robot), idle)
    const cue = getComputedStyle(icon)
    if (forcedColors === 'active') {
      const marker = getComputedStyle(icon, '::after')
      expect(marker.display).not.toBe('none')
      expect(marker.content).not.toBe('none')
      expect(marker.visibility).toBe('visible')
      expect(marker.borderBottomStyle).not.toBe('none')
      expect(marker.borderBottomColor).not.toBe(cellColor)
      expect(Number.parseFloat(marker.borderBottomWidth)).toBeGreaterThan(0)
    } else {
      expect(cue.backgroundColor).not.toBe(backgroundColor)
      expect(cue.backgroundColor).not.toBe(cellColor)
    }
    expect(cue.outlineColor).not.toBe(cellColor)
    expect(cue.outlineStyle).not.toBe('none')
    expect(Number.parseFloat(cue.outlineWidth)).toBeGreaterThan(0)
    expect([cue.outlineColor, cue.outlineStyle, cue.outlineWidth]).not.toEqual([outlineColor, outlineStyle, outlineWidth])
  }
})
