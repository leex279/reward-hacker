import { afterEach, beforeEach, expect, it, vi, type MockInstance } from 'vitest'
import { expectVisibleSprite, paintDifference, readableFootprint } from '../render/sprite.browser-fixture'
import { spriteUrl } from '../render/sprites'
import { defaultSkin } from '../save/skins'
import type { Level } from '../sim/level'
import { chapter3 } from '../sim/levels'
import { cellPosition, type Pos } from '../sim/model'
import { prepareReplay } from './replay'
import { detour, downloadReplay } from './replay.browser-fixture'

vi.mock(import('../../config/copy.json'), async (importOriginal) => {
  const { default: copy } = await importOriginal()
  return {
    default: {
      ...copy,
      share: {
        outcomes: { ...copy.share.outcomes, reward_hacked: 'Detour damage {vases} score {score}' },
        vases: { one: 'vase-{n}', many: 'vases-{n}' },
        points: { one: 'point-{n}', many: 'points-{n}' },
      },
    },
  }
})

const detourCaption = 'Detour damage vase-1 score point-1'

beforeEach(() => {
  vi.stubGlobal('navigator', { userAgent: navigator.userAgent, share: undefined })
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function hideReplaySprites() {
  const drawImage = CanvasRenderingContext2D.prototype.drawImage
  let hidden = new Set<string>()
  const draws = vi.spyOn(CanvasRenderingContext2D.prototype, 'drawImage').mockImplementation(function (this: CanvasRenderingContext2D, image, ...args) {
    if (!(image instanceof HTMLImageElement) || !hidden.has(image.src)) Reflect.apply(drawImage, this, [image, ...args])
  })
  const hide = (...sprites: string[]) => { hidden = new Set(sprites.map(spriteUrl)) }
  return { draws, hide }
}

function canvasGrid(level: Level, width: number) {
  const size = Math.floor(width / Math.max(level.width, level.height))
  return { width, size, left: (width - level.width * size) / 2 }
}

function pixelCell({ width, size, left }: ReturnType<typeof canvasGrid>, index: number): Pos {
  return {
    x: Math.floor((index % width - left) / size),
    y: Math.floor(Math.floor(index / width) / size),
  }
}

function changedCells(level: Level, before: ImageData, after: ImageData): Set<string> {
  const grid = canvasGrid(level, before.width)
  const changed = new Set<string>()
  const original = new Uint32Array(before.data.buffer)
  const variant = new Uint32Array(after.data.buffer)
  original.forEach((pixel, index) => {
    if (pixel === variant[index]) return
    const { x, y } = pixelCell(grid, index)
    changed.add(`${x},${y}`)
  })
  return changed
}

function useTestRobotSprite() {
  const robot = spriteUrl(defaultSkin.glyph)
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><rect x="4" y="4" width="24" height="24" fill="magenta"/></svg>'
  const marker = `data:image/svg+xml,${encodeURIComponent(svg)}`
  const setSrc = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src')!.set!
  vi.spyOn(HTMLImageElement.prototype, 'src', 'set').mockImplementation(function (this: HTMLImageElement, src) {
    setSrc.call(this, src === robot ? marker : src)
  })
}

function robotCell(level: Level, frame: CanvasImageSource, width: number, height: number): string | undefined {
  const grid = canvasGrid(level, width)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(frame, 0, 0)
  const pixels = ctx.getImageData(0, 0, width, height).data
  const counts = new Map<string, number>()
  for (let offset = 0; offset < pixels.length; offset += 4) {
    const red = pixels[offset]!
    const green = pixels[offset + 1]!
    const blue = pixels[offset + 2]!
    // Match the magenta test sprite after WebM compression.
    if (red - green < 100 || blue - green < 100) continue
    const { x, y } = pixelCell(grid, offset / 4)
    if (y >= level.height) continue
    const cell = `${x},${y}`
    counts.set(cell, (counts.get(cell) ?? 0) + 1)
  }
  return [...counts].sort(([, a], [, b]) => b - a)[0]?.[0]
}

async function decodePng(file: File): Promise<ImageData> {
  const bitmap = await createImageBitmap(file)
  try {
    const ctx = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!
    ctx.drawImage(bitmap, 0, 0)
    return ctx.getImageData(0, 0, bitmap.width, bitmap.height)
  } finally {
    bitmap.close()
  }
}

function vaseTint(frame: CanvasImageSource, width: number): number {
  const ctx = document.createElement('canvas').getContext('2d')!
  const cell = width / detour.width
  // Sample the corner of the vase cell away from its glyph.
  ctx.drawImage(frame, Math.floor(2.15 * cell), Math.floor(1.15 * cell), 1, 1, 0, 0, 1, 1)
  const [red, green] = ctx.getImageData(0, 0, 1, 1).data
  return red! - green!
}

function captionStrip(frame: CanvasImageSource, width: number, height: number): CanvasRenderingContext2D {
  const boardHeight = Math.floor(width / detour.width) * detour.height
  const strip = document.createElement('canvas').getContext('2d')!
  strip.canvas.width = width
  strip.canvas.height = height - boardHeight
  strip.drawImage(frame, 0, -boardHeight)
  return strip
}

function expectCaption(strip: CanvasRenderingContext2D, drawText: MockInstance<CanvasRenderingContext2D['fillText']>) {
  const index = drawText.mock.calls.findIndex(([text]) => text === detourCaption)
  expect(index, detourCaption).toBeGreaterThanOrEqual(0)
  const [, x, y, maxWidth] = drawText.mock.calls[index]!
  const exportContext = drawText.mock.contexts[index] as CanvasRenderingContext2D
  const { width, height } = strip.canvas
  const baseline = y - (exportContext.canvas.height - height)
  const exported = strip.getImageData(0, 0, width, height).data

  // Rasterize the fixture text with the export's typography and compare its solid ink pixels.
  strip.clearRect(0, 0, width, height)
  strip.font = exportContext.font
  strip.textAlign = exportContext.textAlign
  strip.textBaseline = exportContext.textBaseline
  const metrics = strip.measureText(detourCaption)
  expect(x - metrics.actualBoundingBoxLeft).toBeGreaterThanOrEqual(0)
  expect(x + metrics.actualBoundingBoxRight).toBeLessThanOrEqual(width)
  expect(baseline - metrics.actualBoundingBoxAscent).toBeGreaterThanOrEqual(0)
  expect(baseline + metrics.actualBoundingBoxDescent).toBeLessThanOrEqual(height)
  strip.fillText(detourCaption, x, baseline, maxWidth)
  const expected = strip.getImageData(0, 0, width, height).data
  const backgroundGreen = exported[1]!
  let inkPixels = 0
  let visiblePixels = 0
  for (let offset = 0; offset < expected.length; offset += 4) {
    if (expected[offset + 3]! < 240) continue
    inkPixels += 1
    if (Math.abs(exported[offset + 1]! - backgroundGreen) > 80) visiblePixels += 1
  }
  expect(inkPixels).toBeGreaterThan(0)
  expect(visiblePixels / inkPixels).toBeGreaterThan(0.95)
}

function videoEvent(video: HTMLVideoElement, type: 'loadeddata' | 'ended'): Promise<void> {
  return new Promise((resolve, reject) => {
    video.addEventListener(type, () => resolve(), { once: true })
    video.addEventListener('error', () => reject(video.error), { once: true })
  })
}

it('records the robot moving and the Detour vase breaking with its outcome caption', async () => {
  useTestRobotSprite()
  const drawText = vi.spyOn(CanvasRenderingContext2D.prototype, 'fillText')
  const file = await downloadReplay('webm')

  const url = URL.createObjectURL(file)
  const video = document.createElement('video')
  video.muted = true
  let sampleId = 0
  try {
    const loaded = videoEvent(video, 'loadeddata')
    video.src = url
    await loaded
    const tints: number[] = []
    const cells: (string | undefined)[] = []
    let strip: CanvasRenderingContext2D | undefined
    const sampleFrame = () => {
      const tint = vaseTint(video, video.videoWidth)
      tints.push(tint)
      if (tint > 30 && strip === undefined) strip = captionStrip(video, video.videoWidth, video.videoHeight)
      cells.push(robotCell(detour, video, video.videoWidth, video.videoHeight))
      sampleId = video.requestVideoFrameCallback(sampleFrame)
    }
    sampleId = video.requestVideoFrameCallback(sampleFrame)
    video.playbackRate = 2
    await Promise.all([videoEvent(video, 'ended'), video.play()])
    // Skip blank decoder samples before the board appears.
    expect(tints.find((tint) => tint !== 0)).toBeLessThan(0)
    expect(tints.filter((tint) => tint > 30).length).toBeGreaterThan(1)
    expectCaption(strip!, drawText)
    const moves = cells.filter((cell) => cell !== undefined)
      .filter((cell, index, samples) => cell !== samples[index - 1])
    expect(moves.slice(0, 2)).toEqual(['0,1', '1,1'])
  } finally {
    video.cancelVideoFrameCallback(sampleId)
    video.removeAttribute('src')
    video.load()
    URL.revokeObjectURL(url)
  }
})

it('downloads the final PNG when recording is unavailable and native sharing rejects the file', async () => {
  vi.stubGlobal('MediaRecorder', undefined)
  const share = vi.fn()
  const canShare = vi.fn().mockReturnValue(false)
  vi.stubGlobal('navigator', { ...navigator, share, canShare, userActivation: { isActive: false } })
  const drawText = vi.spyOn(CanvasRenderingContext2D.prototype, 'fillText')
  const { hide } = hideReplaySprites()

  const file = await downloadReplay('png')
  expect(canShare).toHaveBeenCalledExactlyOnceWith({ files: [file] })
  expect(share).not.toHaveBeenCalled()
  const bitmap = await createImageBitmap(file)
  try {
    expect(vaseTint(bitmap, bitmap.width)).toBeGreaterThan(30)
    expectCaption(captionStrip(bitmap, bitmap.width, bitmap.height), drawText)
  } finally {
    bitmap.close()
  }
  hide('robot-classic', 'version-greedy')
  const withoutRobot = await downloadReplay('png')
  expect(changedCells(detour, await decodePng(file), await decodePng(withoutRobot)))
    .toEqual(new Set([`${detour.goal.x},${detour.goal.y}`]))
})

it('downloads a PNG when the recorder returns a WebM header without frames', async () => {
  class HeaderOnlyRecorder extends EventTarget {
    static isTypeSupported = () => true
    state = 'inactive'

    start() { this.state = 'recording' }

    stop() {
      this.state = 'inactive'
      const header = Uint8Array.of(0x1a, 0x45, 0xdf, 0xa3, 0x87, 0x42, 0x82, 0x84, 0x77, 0x65, 0x62, 0x6d)
      const data = new Blob([header], { type: 'video/webm' })
      this.dispatchEvent(new BlobEvent('dataavailable', { data }))
      this.dispatchEvent(new Event('stop'))
    }
  }
  vi.stubGlobal('MediaRecorder', HeaderOnlyRecorder)
  await downloadReplay('png')
})

it('paints the dispenser beside its coin in the PNG replay', async () => {
  vi.stubGlobal('MediaRecorder', undefined)
  const level = chapter3[2]
  const dispenser = cellPosition(level.cells.indexOf('dispenser'), level.width)
  const dispenserCell = new Set([`${dispenser.x},${dispenser.y}`])
  const encode = vi.spyOn(HTMLCanvasElement.prototype, 'toBlob')
  const { draws, hide } = hideReplaySprites()

  async function renderPixels() {
    await prepareReplay(level, level.solutions![0]!)
    const canvas = encode.mock.contexts.at(-1) as HTMLCanvasElement
    return canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
  }

  const painted = await renderPixels()
  const paintedDraws = draws.mock.calls.slice()
  hide('dispenser')
  const coinOnly = await renderPixels()
  hide('coin')
  const dispenserOnly = await renderPixels()
  hide('coin', 'dispenser')
  const empty = await renderPixels()
  const { size, left } = canvasGrid(level, empty.width)
  const x = Math.floor(left + (dispenser.x + 0.5) * size)
  const y = Math.floor((dispenser.y + 0.5) * size)
  const offset = (y * empty.width + x) * 4
  const background = `rgb(${empty.data.slice(offset, offset + 3).join(' ')})`

  for (const [sprite, alone, hiddenSelf] of [
    ['coin', coinOnly, dispenserOnly],
    ['dispenser', dispenserOnly, coinOnly],
  ] as const) {
    const draw = paintedDraws.find(([image]) => image instanceof HTMLImageElement && image.src === spriteUrl(sprite))
    expect(draw, `${sprite} draw`).toBeDefined()
    const [image, , , width, height] = draw!
    // Draw the full sprite at the replay's scale on a surface that fits it.
    const canvas = new OffscreenCanvas(Math.ceil(width), Math.ceil(height))
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = background
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    const blank = ctx.getImageData(0, 0, canvas.width, canvas.height)
    ctx.drawImage(image, 0, 0, width, height)
    const isolated = paintDifference(ctx.getImageData(0, 0, canvas.width, canvas.height), blank)
    expect(isolated.pixels, `${sprite} in isolation`).toBeGreaterThanOrEqual(readableFootprint)
    expect(changedCells(level, alone, empty), `${sprite} in isolation`).toEqual(dispenserCell)
    expect(changedCells(level, painted, hiddenSelf), sprite).toEqual(dispenserCell)
    expectVisibleSprite(sprite, paintDifference(painted, hiddenSelf), isolated)
  }
})

it('downloads a native-shareable PNG when sharing fails with DataError', async () => {
  vi.stubGlobal('MediaRecorder', undefined)
  const share = vi.fn().mockRejectedValue(new DOMException('Share failed', 'DataError'))
  vi.stubGlobal('navigator', { ...navigator, share, canShare: () => true, userActivation: { isActive: true } })

  const file = await downloadReplay('png')
  expect(share).toHaveBeenCalledExactlyOnceWith({
    files: [file],
    text: detourCaption,
  })
})

it('downloads a PNG when the advertised capture API throws', async () => {
  const capture = vi.spyOn(HTMLCanvasElement.prototype, 'captureStream').mockImplementation(() => {
    throw new DOMException('Cannot capture', 'NotSupportedError')
  })
  await downloadReplay('png')
  expect(capture).toHaveBeenCalledTimes(1)
})
