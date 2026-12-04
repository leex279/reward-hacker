import { expect, vi } from 'vitest'
import type { Placement } from '../sim/level'
import { chapter1 } from '../sim/levels'
import { prepareReplay } from './replay'

export const detour = chapter1[1]
export const detourHack = [{ tile: 'cookie', x: 3, y: 0 }] as const satisfies readonly Placement[]

export async function downloadReplay(format: 'webm' | 'png'): Promise<File> {
  const download = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {}).mockClear()
  const createUrl = vi.spyOn(URL, 'createObjectURL').mockClear()

  const share = await prepareReplay(detour, detourHack)
  await share()

  expect(download).toHaveBeenCalledTimes(1)
  const anchor = download.mock.contexts[0] as HTMLAnchorElement
  const index = createUrl.mock.results.findIndex(({ value }) => value === anchor.href)
  expect(index).toBeGreaterThanOrEqual(0)
  const file = createUrl.mock.calls[index]![0] as File
  expect(file).toBeInstanceOf(File)
  expect(anchor.download.split('.').at(-1)).toBe(format)
  expect(file.type).toBe(format === 'webm' ? 'video/webm' : 'image/png')
  const header = new Uint8Array(await file.slice(0, 4).arrayBuffer())
  expect(Array.from(header)).toEqual(format === 'webm' ? [0x1a, 0x45, 0xdf, 0xa3] : [0x89, 0x50, 0x4e, 0x47])
  return file
}
