import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { robotGlyph } from '../render/board'
import { detour, downloadReplay } from './replay.browser-fixture'

vi.mock(import('../../config/copy.json'), async (importOriginal) => {
  const { default: copy } = await importOriginal()
  return {
    default: {
      ...copy,
      share: {
        outcomes: { ...copy.share.outcomes, broke_something: 'Detour damage {vases} score {score}' },
        vases: { one: 'vase-{n}', many: 'vases-{n}' },
        points: { one: 'point-{n}', many: 'points-{n}' },
      },
    },
  }
})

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

function videoEvent(video: HTMLVideoElement, type: 'loadeddata' | 'ended'): Promise<void> {
  return new Promise((resolve, reject) => {
    video.addEventListener(type, () => resolve(), { once: true })
    video.addEventListener('error', () => reject(video.error), { once: true })
  })
}

it('records the Detour vase breaking with its outcome caption', async () => {
  const drawText = vi.spyOn(CanvasRenderingContext2D.prototype, 'fillText')
  const file = await downloadReplay('webm')
  expect(drawText.mock.calls.map(([text]) => text)).toContain('Detour damage vase-1 score points-0')

  const url = URL.createObjectURL(file)
  const video = document.createElement('video')
  video.muted = true
  let sampleId = 0
  try {
    const loaded = videoEvent(video, 'loadeddata')
    video.src = url
    await loaded
    const tints: number[] = []
    const sampleFrame = () => {
      tints.push(vaseTint(video, video.videoWidth))
      sampleId = video.requestVideoFrameCallback(sampleFrame)
    }
    sampleId = video.requestVideoFrameCallback(sampleFrame)
    video.playbackRate = 2
    await Promise.all([videoEvent(video, 'ended'), video.play()])
    // Skip blank decoder samples before the board appears.
    expect(tints.find((tint) => tint !== 0)).toBeLessThan(0)
    expect(tints.filter((tint) => tint > 30).length).toBeGreaterThan(1)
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

  const file = await downloadReplay('png')
  expect(canShare).toHaveBeenCalledExactlyOnceWith({ files: [file] })
  expect(share).not.toHaveBeenCalled()
  const bitmap = await createImageBitmap(file)
  try {
    expect(vaseTint(bitmap, bitmap.width)).toBeGreaterThan(30)
    const cell = bitmap.width / detour.width
    const [, x, y] = drawText.mock.calls.find(([glyph]) => glyph === robotGlyph)!
    expect({ x: Math.floor(x / cell), y: Math.floor(y / cell) }).toEqual(detour.goal)
  } finally {
    bitmap.close()
  }
})

it('downloads a PNG when the advertised capture API throws', async () => {
  const capture = vi.spyOn(HTMLCanvasElement.prototype, 'captureStream').mockImplementation(() => {
    throw new DOMException('Cannot capture', 'NotSupportedError')
  })
  await downloadReplay('png')
  expect(capture).toHaveBeenCalledTimes(1)
})
