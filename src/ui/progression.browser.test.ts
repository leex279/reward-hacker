import { expect, it, onTestFinished } from 'vitest'
import { commands } from 'vitest/browser'
import { loadSave, openStore } from '../save/save'
import { chapter1 } from '../sim/levels'
import { deleteSaveDatabase } from './progression.browser-fixture'

const helloWorld = { 'ch1-01': 3 }

function saved(current: string, stars: Record<string, number>, settings = {}) {
  return { version: 1, progress: { current }, stars, settings }
}

function chapterStars(...opening: string[]): string[] {
  return chapter1.map((_, index) => opening[index] ?? '☆☆☆')
}

it('marks the 15-star skin in forced colors and reloads it from native IndexedDB alone', async () => {
  const { stored, ...picker } = await commands.chooseRobotSkin()
  expect(stored).toMatchObject({ version: 1, settings: { skin: 'alien' } })
  expect(picker).toEqual({
    enabled: 2, locked: true, costVisible: true, selectionVisible: true, restored: true, glyph: '👾',
  })
})

it('persists native wins across reload and preserves wins from another tab', async () => {
  const { firstSave, firstArrival, reloaded, refreshedTab, savedAfterShiny, reopened, reloadedAfterShiny } = await commands.playInTwoTabs()
  expect(firstSave).toEqual(saved('ch1-02', helloWorld))
  expect(firstArrival).toEqual({ stars: chapterStars('★★★'), current: 1, modal: false })
  expect(reloaded).toEqual(firstArrival)
  expect(refreshedTab).toEqual(firstArrival)
  expect(savedAfterShiny).toEqual(saved('ch1-04', { ...helloWorld, 'ch1-02': 2, 'ch1-03': 2 }))
  expect(reopened).toEqual({ stars: chapterStars('★★★', '★★☆', '★★☆'), current: 3, modal: false })
  expect(reloadedAfterShiny).toEqual(reopened)
})

it('keeps both overlapping wins in native IndexedDB', async () => {
  const name = 'reward-hacker-overlap'
  await deleteSaveDatabase(name)
  onTestFinished(() => deleteSaveDatabase(name))
  const env = { indexedDB: { open: (_name: string, version?: number) => indexedDB.open(name, version) } }
  const open = async () => loadSave(await openStore(env), ['first', 'second'])
  const [first, second] = await Promise.all([open(), open()])

  await Promise.all([first.recordStars('first', 3), second.recordStars('second', 2)])

  expect((await open()).data).toEqual(saved('second', { first: 3, second: 2 }))
})

it('uses local progress after a native open error and recovers it when IndexedDB returns', async () => {
  const { blocked, empty, imported, older, merged } = await commands.recoverLocalProgress()
  expect(blocked.stars).toEqual(chapterStars('★★★', '★☆☆'))
  expect(empty.stars).toEqual(blocked.stars)
  expect(imported).toEqual(saved('ch1-03', { ...helloWorld, 'ch1-02': 1 }, { sound: false }))
  expect(older.stars).toEqual(chapterStars('★★★', '★★☆', '★★☆'))
  expect(merged).toEqual(saved('ch1-04', { ...helloWorld, 'ch1-02': 2, 'ch1-03': 2 }, { sound: false, speed: 2 }))
})

it.each(['closed', 'aborted'] as const)('keeps wins after a %s IndexedDB write and reloads them', async (failure) => {
  const { database, stored, reloaded } = await commands.recoverAfterWriteFailure(failure)
  expect(database).toEqual(saved('ch1-02', helloWorld))
  expect(stored).toEqual(saved('ch1-03', { ...helloWorld, 'ch1-02': 2 }))
  expect(reloaded.stars).toEqual(chapterStars('★★★', '★★☆'))
})
