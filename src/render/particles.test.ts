import { afterEach, expect, it, vi } from 'vitest'
import { createParticles } from './particles'

function layer(reducedMotion = false) {
  const context = {
    beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), fill: vi.fn(), clearRect: vi.fn(),
  }
  const canvas = { width: 0, height: 0, clientWidth: 200, clientHeight: 100, getContext: () => context }
  const request = vi.fn<(draw: FrameRequestCallback) => number>().mockReturnValue(7)
  const cancel = vi.fn()
  vi.stubGlobal('window', {
    devicePixelRatio: 2,
    matchMedia: (query: string) => ({ matches: reducedMotion && query === '(prefers-reduced-motion: reduce)' }),
    requestAnimationFrame: request,
    cancelAnimationFrame: cancel,
  })
  return { particles: createParticles(canvas as unknown as HTMLCanvasElement), canvas, context, request, cancel }
}

afterEach(() => vi.unstubAllGlobals())

it('draws overlapping bursts at device resolution and clears the final frame', () => {
  const { particles, canvas, context, request } = layer()
  particles.burst(0.25, 0.5)
  particles.burst(0.75, 0.5)
  expect([canvas.width, canvas.height]).toEqual([400, 200])
  expect(request).toHaveBeenCalledTimes(1)

  const now = performance.now()
  request.mock.calls[0]![0](now + 100)
  expect(context.fill).toHaveBeenCalledTimes(24)
  expect(request).toHaveBeenCalledTimes(2)

  request.mock.calls[1]![0](now + 501)
  expect(context.clearRect).toHaveBeenLastCalledWith(0, 0, 400, 200)
  expect(context.fill).toHaveBeenCalledTimes(24)
  expect(request).toHaveBeenCalledTimes(2)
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
  const { particles, canvas, request } = layer(true)
  particles.burst(0.5, 0.5)
  expect([canvas.width, canvas.height]).toEqual([0, 0])
  expect(request).not.toHaveBeenCalled()
})
