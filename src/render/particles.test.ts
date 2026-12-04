import { afterEach, expect, it, vi } from 'vitest'
import { createParticles } from './particles'

function layer(reducedMotion = false) {
  const moveTo = vi.fn<(x: number, y: number) => void>()
  const context = {
    beginPath: vi.fn(), moveTo, lineTo: vi.fn(), fill: vi.fn(() => moveTo.mock.lastCall), clearRect: vi.fn(),
  }
  const canvas = { width: 0, height: 0, clientWidth: 200, clientHeight: 100, getContext: () => context }
  const request = vi.fn<(draw: FrameRequestCallback) => number>().mockReturnValue(7)
  const cancel = vi.fn()
  const media = { matches: reducedMotion }
  vi.stubGlobal('window', {
    devicePixelRatio: 2,
    matchMedia: (query: string) => query === '(prefers-reduced-motion: reduce)' ? media : { matches: false },
    requestAnimationFrame: request,
    cancelAnimationFrame: cancel,
  })
  const drawFrame = (time: number) => {
    const pending = request.mock.calls.slice()
    request.mockClear()
    for (const [draw] of pending) draw(time)
  }
  return { particles: createParticles(canvas as unknown as HTMLCanvasElement), canvas, context, request, cancel, media, drawFrame }
}

afterEach(() => vi.unstubAllGlobals())

it('draws overlapping bursts at device resolution and clears the final frame', () => {
  const { particles, canvas, context, request, drawFrame } = layer()
  const origins = [0.25, 0.75]
  for (const x of origins) particles.burst(x, 0.5)
  expect([canvas.width, canvas.height]).toEqual([canvas.clientWidth * 2, canvas.clientHeight * 2])

  const now = performance.now()
  drawFrame(now + 100)
  const tips = context.fill.mock.results.map(({ value }) => value)
  for (const origin of origins) {
    expect(tips.some((tip) => tip && Math.hypot(tip[0] - origin * canvas.width, tip[1] - canvas.height / 2) < 50))
      .toBe(true)
  }
  expect(request).toHaveBeenCalled()

  context.clearRect.mockClear()
  context.fill.mockClear()
  drawFrame(now + 1000)
  expect(context.clearRect).toHaveBeenCalledWith(0, 0, canvas.width, canvas.height)
  expect(context.fill).not.toHaveBeenCalled()
  expect(request).not.toHaveBeenCalled()
})

it('cancels the frame and clears active shards on reset', () => {
  const { particles, context, request, cancel } = layer()
  particles.burst(0.5, 0.5)
  request.mock.calls[0]![0](performance.now())
  context.clearRect.mockClear()

  particles.clear()

  expect(cancel).toHaveBeenCalledWith(7)
  expect(context.clearRect).toHaveBeenCalledWith(0, 0, 400, 200)
})

it('leaves the canvas idle with reduced motion', () => {
  const { particles, request } = layer(true)
  particles.burst(0.5, 0.5)
  expect(request).not.toHaveBeenCalled()
})

it('clears the next frame and stops drawing when reduced motion is enabled mid-burst', () => {
  const { particles, canvas, context, request, media, drawFrame } = layer()
  particles.burst(0.5, 0.5)
  const now = performance.now()
  drawFrame(now + 100)
  expect(context.fill).toHaveBeenCalled()
  expect(request).toHaveBeenCalled()

  media.matches = true
  context.clearRect.mockClear()
  context.fill.mockClear()
  drawFrame(now + 150)
  expect(context.clearRect).toHaveBeenCalledWith(0, 0, canvas.width, canvas.height)
  expect(context.fill).not.toHaveBeenCalled()
  expect(request).not.toHaveBeenCalled()
})
