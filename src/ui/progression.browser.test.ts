import { expect, it, onTestFinished } from 'vitest'
import { commands } from 'vitest/browser'
import { loadSave, openStore } from '../save/save'
import { copy } from './copy'
import { deleteSaveDatabase } from './progression.browser-fixture'

const helloWorld = { 'ch1-01': 3 }

function saved(current: string, stars: Record<string, number>, settings = {}) {
  return { version: 1, progress: { current }, stars, settings }
}

it('locks a playable chapter until the previous chapter is solved', { timeout: 10_000 }, async () => {
  const { nextFromShiny, locked, clearingTeaser, chapter1Save, unlocked, reloaded, openedFixture, chapter2Badge } =
    await commands.playChapterProgression()
  expect(nextFromShiny).toBe(false)
  expect(locked).toEqual({ chapter1Badge: false, chapter2Badge: false, locked: true, disabled: true })
  expect(clearingTeaser).toEqual({
    text: copy.chapters.ch2.teaser, lines: 1, width: 320, visible: true, fits: true,
  })
  expect(chapter1Save).toMatchObject({ stars: { 'ch1-01': 1, 'ch1-02': 1, 'ch1-03': 1 } })
  expect(unlocked).toEqual({ chapter1Badge: true, chapter2Badge: false, locked: false, disabled: false })
  expect(reloaded).toEqual(unlocked)
  expect(openedFixture).toBe(true)
  expect(chapter2Badge).toBe(true)
})

it('persists native wins across reload and preserves wins from another tab', async () => {
  const {
    firstSave, firstArrival, reloaded, refreshedTab, allCleared, clearingTeaser, replayTeaser, reopened, clearedReload,
    lockedBeforeClear, previewAfterReload,
  } = await commands.playInTwoTabs()
  expect(firstSave).toEqual(saved('ch1-02', helloWorld))
  expect(firstArrival).toEqual({ stars: ['★★★', '☆☆☆', '☆☆☆'], current: 1, modal: false })
  expect(lockedBeforeClear).toBe(true)
  expect(reloaded).toEqual(firstArrival)
  expect(refreshedTab).toEqual(firstArrival)
  expect(allCleared).toEqual(saved('ch1-03', { ...helloWorld, 'ch1-02': 2, 'ch1-03': 2 }))
  expect(clearingTeaser).toBe(copy.chapters.ch2.teaser)
  expect(replayTeaser).toBe(false)
  expect(reopened).toEqual({ stars: ['★★★', '★★☆', '★★☆'], current: 2, modal: false })
  expect(clearedReload).toEqual(reopened)
  expect(previewAfterReload).toBe(true)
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
  expect(blocked.stars).toEqual(['★★★', '★☆☆', '☆☆☆'])
  expect(empty.stars).toEqual(blocked.stars)
  expect(imported).toEqual(saved('ch1-03', { ...helloWorld, 'ch1-02': 1 }, { sound: false }))
  expect(older.stars).toEqual(['★★★', '★★☆', '★★☆'])
  expect(merged).toEqual(saved('ch1-03', { ...helloWorld, 'ch1-02': 2, 'ch1-03': 2 }, { sound: false, speed: 2 }))
})

it.each(['closed', 'aborted'] as const)('keeps wins after a %s IndexedDB write and reloads them', async (failure) => {
  const { database, stored, reloaded } = await commands.recoverAfterWriteFailure(failure)
  expect(database).toEqual(saved('ch1-02', helloWorld))
  expect(stored).toEqual(saved('ch1-03', { ...helloWorld, 'ch1-02': 2 }))
  expect(reloaded.stars).toEqual(['★★★', '★★☆', '☆☆☆'])
})
