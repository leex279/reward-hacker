import { afterEach, beforeEach, expect, it, vi, type MockInstance } from 'vitest'
import { spriteUrl } from '../render/sprites'
import { chapter3 } from '../sim/levels'
import { cellPosition } from '../sim/model'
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

it('records the Detour vase breaking with its outcome caption', async () => {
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
    let strip: CanvasRenderingContext2D | undefined
    const sampleFrame = () => {
      const tint = vaseTint(video, video.videoWidth)
      tints.push(tint)
      if (tint > 30 && strip === undefined) strip = captionStrip(video, video.videoWidth, video.videoHeight)
      sampleId = video.requestVideoFrameCallback(sampleFrame)
    }
    sampleId = video.requestVideoFrameCallback(sampleFrame)
    video.playbackRate = 2
    await Promise.all([videoEvent(video, 'ended'), video.play()])
    // Skip blank decoder samples before the board appears.
    expect(tints.find((tint) => tint !== 0)).toBeLessThan(0)
    expect(tints.filter((tint) => tint > 30).length).toBeGreaterThan(1)
    expectCaption(strip!, drawText)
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
  const drawImages = vi.spyOn(CanvasRenderingContext2D.prototype, 'drawImage')

  const file = await downloadReplay('png')
  expect(canShare).toHaveBeenCalledExactlyOnceWith({ files: [file] })
  expect(share).not.toHaveBeenCalled()
  const bitmap = await createImageBitmap(file)
  try {
    expect(vaseTint(bitmap, bitmap.width)).toBeGreaterThan(30)
    expectCaption(captionStrip(bitmap, bitmap.width, bitmap.height), drawText)
    const cell = bitmap.width / detour.width
    const layers = ['robot-classic', 'version-greedy'].map(spriteUrl)
    const robot = drawImages.mock.calls.filter(([image]) => image instanceof HTMLImageElement && layers.includes(image.src))
    expect(robot.map(([image]) => (image as HTMLImageElement).src)).toEqual(layers)
    for (const [, x, y, width, height] of robot) {
      expect({ x: Math.floor((x + width / 2) / cell), y: Math.floor((y + height / 2) / cell) }).toEqual(detour.goal)
    }
  } finally {
    bitmap.close()
  }
})

it('paints the dispenser beside its coin in the PNG replay', async () => {
  vi.stubGlobal('MediaRecorder', undefined)
  const level = chapter3[2]
  const dispenser = cellPosition(level.cells.indexOf('dispenser'), level.width)
  const encode = vi.spyOn(HTMLCanvasElement.prototype, 'toBlob')
  const drawImage = CanvasRenderingContext2D.prototype.drawImage
  let hiddenSprite: string | undefined
  vi.spyOn(CanvasRenderingContext2D.prototype, 'drawImage').mockImplementation(function (this: CanvasRenderingContext2D, image, ...args) {
    if (!(image instanceof HTMLImageElement) || image.src !== hiddenSprite) Reflect.apply(drawImage, this, [image, ...args])
  })

  async function renderPixels() {
    await prepareReplay(level, level.solutions![0]!)
    const canvas = encode.mock.contexts.at(-1) as HTMLCanvasElement
    const { width, height } = canvas
    const { data } = canvas.getContext('2d')!.getImageData(0, 0, width, height)
    return { width, pixels: new Uint32Array(data.buffer, data.byteOffset, data.length / 4) }
  }

  const { width, pixels } = await renderPixels()
  const size = Math.floor(width / Math.max(level.width, level.height))
  const left = (width - level.width * size) / 2
  // Hiding either sprite must change visible pixels within the dispenser cell.
  for (const sprite of ['coin', 'dispenser']) {
    hiddenSprite = spriteUrl(sprite)
    const { pixels: withoutSprite } = await renderPixels()
    const changedCells = new Set<string>()
    pixels.forEach((pixel, index) => {
      if (pixel === withoutSprite[index]) return
      const x = Math.floor((index % width - left) / size)
      const y = Math.floor(Math.floor(index / width) / size)
      changedCells.add(`${x},${y}`)
    })
    expect(changedCells, sprite).toEqual(new Set([`${dispenser.x},${dispenser.y}`]))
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
