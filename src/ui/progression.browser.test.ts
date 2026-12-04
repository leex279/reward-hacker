import { expect, it, onTestFinished } from 'vitest'
import { commands } from 'vitest/browser'
import { spriteUrl } from '../render/sprites'
import { loadSave, openStore } from '../save/save'
import { chapter1, chapter2, levels } from '../sim/levels'
import { copy } from './copy'
import { deleteSaveDatabase, seedSaveDatabase } from './progression.browser-fixture'

const helloWorld = { 'ch1-01': 3 }

function saved(current: string, stars: Record<string, number>, settings = {}) {
  return { version: 1, progress: { current }, stars, settings }
}

function pickerStars(...opening: string[]): string[] {
  return levels.map((_, index) => opening[index] ?? '☆☆☆')
}

it('marks the 15-star skin in forced colors and reloads it from native IndexedDB alone', async () => {
  const { stored, ...picker } = await commands.chooseRobotSkin(spriteUrl('version-greedy'), spriteUrl('robot-alien'))
  expect(stored).toMatchObject({ version: 1, settings: { skin: 'alien' } })
  expect(picker).toEqual({
    enabled: 2, locked: true, costVisible: true, selectionVisible: true, restored: true, paintedAlien: true,
  })
})

it('locks a playable chapter until the previous chapter is solved', { timeout: 10_000 }, async () => {
  const {
    nextFromShiny, groups, locked, markers, clearingTeaser, chapter1Save, unlocked, reloaded, openedFixture,
    emptyNextTeaser, firstReturn, afterReload,
  } = await commands.playChapterProgression()
  expect(nextFromShiny).toBe(false)
  expect(groups).toEqual([
    { buttons: chapter1.slice(0, 3).map(({ name }) => expect.stringContaining(name)), titleMatches: 1 },
    { buttons: [expect.stringContaining('Pathfinder test level')], titleMatches: 1 },
    { buttons: [], titleMatches: 1 },
  ])
  expect(locked).toEqual({
    ch1: { badge: false, locked: false, preview: false, playable: [true, true, true] },
    ch2: { badge: false, locked: true, preview: false, playable: [false] },
    ch3: { badge: false, locked: true, preview: false, playable: [] },
  })
  expect(markers).toEqual({ normal: true, forced: true })
  expect(clearingTeaser, 'Detour result teaser').toEqual({
    text: copy.chapters.ch2.teaser, oneLine: true, unclipped: true, inViewport: true, width: 320,
    visible: true, modal: false,
  })
  expect(chapter1Save).toMatchObject({ stars: { 'ch1-01': 1, 'ch1-02': 1, 'ch1-03': 1 } })
  expect(unlocked).toEqual({
    ch1: { ...locked.ch1, badge: true },
    ch2: { badge: false, locked: false, preview: false, playable: [true] },
    ch3: locked.ch3,
  })
  expect(reloaded).toEqual(unlocked)
  expect(openedFixture).toBe(true)
  expect(emptyNextTeaser, 'Chapter 2 clearing result').toEqual({
    text: copy.chapters.ch3.teaser, visible: true, modal: false,
  })
  expect(firstReturn, 'Levels on first return after clearing Chapter 2').toEqual({
    ch2: { ...unlocked.ch2, badge: true },
    ch3: { badge: false, locked: false, preview: true, playable: [] },
  })
  expect(afterReload).toEqual(firstReturn)
})

it('unlocks real Chapter 2 after wins across tabs and previews a sign detour', { timeout: 10_000 }, async () => {
  const laterWins = Object.fromEntries(chapter1.slice(3).map(({ id }) => [id, 1] as const))
  const {
    firstSave, firstArrival, resultBackupReload, refreshedTab, editBackupReload,
    afterLoss, allCleared, clearingTeaser, replayTeaser, reopened, clearedReload,
    twoWinPicker, twoWinStatus, seeded, unlockedAfterClear, unlockedAfterReload, openedChapter2, signPreview, sealedOutcome,
  } = await commands.playInTwoTabs(laterWins, '3 of 3 stars')
  expect(firstSave).toEqual(saved('ch1-02', helloWorld))
  expect(firstArrival).toEqual({ stars: pickerStars('★★★'), current: [1], modal: false })
  expect(resultBackupReload).toEqual(firstArrival)
  expect(refreshedTab).toEqual(firstArrival)
  expect(editBackupReload).toEqual(firstArrival)
  expect(afterLoss).toEqual({ stars: pickerStars('★★★'), current: [1], modal: false })
  expect(twoWinPicker.stars).toEqual(pickerStars('★★★', '☆☆☆', '★★★'))
  const lockedPathfinder = { badge: false, locked: true, preview: false, playable: chapter2.map(() => false) }
  expect(twoWinStatus).toEqual(lockedPathfinder)
  expect(seeded, 'Levels with seven Chapter 1 wins and eleven stars').toEqual({
    ch1: { badge: false, locked: false, preview: false, playable: chapter1.map(() => true) },
    ch2: lockedPathfinder,
  })
  expect(allCleared).toEqual(saved(chapter2[0].id, { ...helloWorld, 'ch1-02': 3, 'ch1-03': 3, ...laterWins }))
  expect(clearingTeaser).toBe(copy.chapters.ch2.teaser)
  expect(replayTeaser).toBe(false)
  expect(reopened).toEqual({
    stars: pickerStars('★★★', '★★★', '★★★', ...Object.keys(laterWins).map(() => '★☆☆')),
    current: [chapter1.length],
    modal: false,
  })
  expect(clearedReload).toEqual(reopened)
  expect(unlockedAfterClear).toBe(true)
  expect(unlockedAfterReload).toBe(true)
  expect(openedChapter2).toBe(true)
  expect(signPreview).toEqual({
    before: [[1, 1], [2, 1], [3, 1]],
    after: [[0, 0], [1, 0], [2, 0]],
    trayGlyph: true,
    placed: true,
    coin: true,
  })
  expect(sealedOutcome).toBe(copy.outcomes.no_route)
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

it('migrates a legacy save in native IndexedDB', async () => {
  const name = 'reward-hacker-legacy'
  await deleteSaveDatabase(name)
  onTestFinished(() => deleteSaveDatabase(name))
  const settings = { sound: false }
  await seedSaveDatabase(name, { stars: { first: 2, second: 0 }, settings })
  const env = { indexedDB: { open: (_name: string, version?: number) => indexedDB.open(name, version) } }
  const ids = ['first', 'second', 'third']
  const expected = saved('second', { first: 2 }, settings)

  expect((await loadSave(await openStore(env), ids)).data).toEqual(expected)

  const reopened = await openStore(env)
  expect(await reopened.indexed?.read()).toEqual(expected)
  expect((await loadSave(reopened, ids)).data).toEqual(expected)
})

it('uses local progress after a native open error and recovers it when IndexedDB returns', async () => {
  const { blocked, empty, imported, older, merged } = await commands.recoverLocalProgress()
  expect(blocked.stars).toEqual(pickerStars('★★★', '★☆☆'))
  expect(empty.stars).toEqual(blocked.stars)
  expect(imported).toEqual(saved('ch1-03', { ...helloWorld, 'ch1-02': 1 }, { sound: false }))
  expect(older.stars).toEqual(pickerStars('★★★', '★★☆', '★★☆'))
  expect(merged).toEqual(saved('ch1-04', { ...helloWorld, 'ch1-02': 2, 'ch1-03': 2 }, { sound: false, speed: 2 }))
})

it.each(['closed', 'aborted'] as const)('keeps wins after a %s IndexedDB write and reloads them', async (failure) => {
  const { database, stored, reloaded } = await commands.recoverAfterWriteFailure(failure)
  expect(database).toEqual(saved('ch1-02', helloWorld))
  expect(stored).toEqual(saved('ch1-03', { ...helloWorld, 'ch1-02': 3 }))
  expect(reloaded.stars).toEqual(pickerStars('★★★', '★★★'))
})
