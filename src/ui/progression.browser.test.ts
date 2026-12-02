import { expect, it } from 'vitest'
import { commands } from 'vitest/browser'

const helloWorld = { 'ch1-01': 3 }

function saved(current: string, stars: Record<string, number>, settings = {}) {
  return { version: 1, progress: { current }, stars, settings }
}

it('persists native wins across reload and preserves wins from another tab', async () => {
  const { firstSave, reloaded, both, reopened, bothReloaded } = await commands.playInTwoTabs()
  expect(firstSave).toEqual(saved('ch1-02', helloWorld))
  expect(reloaded).toEqual({ stars: ['★★★', '☆☆☆', '☆☆☆'], modal: false })
  expect(both).toEqual(saved('ch1-02', { ...helloWorld, 'ch1-03': 2 }))
  expect(reopened.stars).toEqual(['★★★', '☆☆☆', '★★☆'])
  expect(bothReloaded).toEqual(reopened)
})

it('uses local progress after a native open error and recovers it when IndexedDB returns', async () => {
  const { blocked, empty, imported, older, merged } = await commands.recoverLocalProgress()
  expect(blocked.stars).toEqual(['★★★', '☆☆☆', '☆☆☆'])
  expect(empty.stars).toEqual(blocked.stars)
  expect(imported).toEqual(saved('ch1-02', helloWorld, { sound: false }))
  expect(older.stars).toEqual(['★★★', '☆☆☆', '★★☆'])
  expect(merged).toEqual(saved('ch1-02', { ...helloWorld, 'ch1-03': 2 }, { sound: false, speed: 2 }))
})

it('falls back to a durable local save when the opened database stops accepting writes', async () => {
  const { stored, reloaded } = await commands.recoverAfterWriteFailure()
  expect(stored).toEqual(saved('ch1-03', { ...helloWorld, 'ch1-02': 2 }))
  expect(reloaded.stars).toEqual(['★★★', '★★☆', '☆☆☆'])
})
