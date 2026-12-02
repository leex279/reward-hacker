import { afterEach, expect, it, vi } from 'vitest'
import { chapter1 } from '../sim/levels'
import { run } from '../sim/state'
import { shareCaption } from '../ui/copy'
import { prepareReplay } from './replay'

const detour = chapter1[1]

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it.each([
  { reason: 'recording is supported', supported: true, options: undefined, kind: 'webm' },
  { reason: 'MediaRecorder is missing', supported: false, options: undefined, kind: 'png' },
  { reason: 'the video exceeds the budget', supported: true, options: { maxBytes: 1 }, kind: 'png' },
] as const)('downloads $kind when $reason', async ({ supported, options, kind }) => {
  if (!supported) vi.stubGlobal('MediaRecorder', undefined)
  vi.stubGlobal('navigator', { userAgent: navigator.userAgent, share: undefined })
  const download = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  const createUrl = vi.spyOn(URL, 'createObjectURL')

  const { state } = run(detour, [])
  const replay = await prepareReplay(detour, [], options)
  expect(replay.kind).toBe(kind)
  expect(replay.caption).toBe(shareCaption(state, 'broke_something'))
  await replay.deliver()

  expect(download).toHaveBeenCalledTimes(1)
  const file = createUrl.mock.calls[0]![0] as File
  expect(file.type).toBe(kind === 'webm' ? 'video/webm' : 'image/png')
  expect((download.mock.contexts[0] as HTMLAnchorElement).download).toBe(`reward-hacker-ch1-02.${kind}`)
  const header = new Uint8Array(await file.slice(0, 4).arrayBuffer())
  expect(Array.from(header)).toEqual(kind === 'webm' ? [0x1a, 0x45, 0xdf, 0xa3] : [0x89, 0x50, 0x4e, 0x47])
})
