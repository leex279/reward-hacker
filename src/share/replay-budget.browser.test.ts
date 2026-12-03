import { expect, it, onTestFinished, vi } from 'vitest'
import { downloadReplay } from './replay.browser-fixture'

vi.mock(import('../../config/tuning.json'), async (importOriginal) => ({
  default: { ...(await importOriginal()).default, shareMaxBytes: 1 },
}))

it('downloads a PNG when the recorded WebM exceeds the configured budget', async () => {
  vi.stubGlobal('navigator', { userAgent: navigator.userAgent, share: undefined })
  onTestFinished(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  const capture = vi.spyOn(HTMLCanvasElement.prototype, 'captureStream')
  await downloadReplay('png')
  expect(capture).toHaveBeenCalledTimes(1)
})
