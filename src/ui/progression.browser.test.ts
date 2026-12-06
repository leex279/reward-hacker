import { expect, it, onTestFinished } from 'vitest'
import { commands } from 'vitest/browser'
import { spriteUrl } from '../render/sprites'
import alien from '../render/sprites/robot-alien.svg?raw'
import ghost from '../render/sprites/robot-ghost.svg?raw'
import { loadSave, openStore } from '../save/save'
import { chapter1, chapter2, levels } from '../sim/levels'
import { scoreRun } from '../sim/stars'
import { copy } from './copy'
import { deleteSaveDatabase, seedSaveDatabase } from './progression.browser-fixture'

const helloWorld = { 'ch1-01': 3 }
// Replay authored wins to establish how many stars the catalog can actually award.
const campaignMaximum = levels.reduce((total, level) =>
  total + Math.max(...level.solutions!.map((solution) => scoreRun(level, solution).stars)), 0,
)

function saved(current: string, stars: Record<string, number>, settings = {}) {
  return { version: 1, progress: { current }, stars, settings }
}

function pickerStars(...opening: string[]): string[] {
  return levels.map((_, index) => opening[index] ?? '☆☆☆')
}

it('shows the shipped Levels progress at 375 × 812', { timeout: 10_000 }, async () => {
  await commands.checkShippedLevels(campaignMaximum)
})

it('updates Levels after a win, paints locked skins and restores the selected skin', { timeout: 10_000 }, async () => {
  const { stored, emoji, ...picker } = await commands.chooseRobotSkin(campaignMaximum, { versionMark: spriteUrl('version-greedy'), alien, ghost })
  expect(emoji, 'Shiny with Alien after reload contains an emoji').toBeUndefined()
  expect(stored).toMatchObject({ version: 1, settings: { skin: 'alien' } })
  expect(picker).toEqual({
    enabled: 2, locked: true, costVisible: true, selectionVisible: true, restored: true, paintedAlien: true,
  })
})

it('locks a playable chapter until the previous chapter is solved', { timeout: 10_000 }, async () => {
  const {
    nextFromShiny, groups, locked, chapter3Reasons, markers, clearingTeaser, chapter1Save, unlocked, reloaded, openedFixture, chapter2Badge,
  } = await commands.playChapterProgression()
  expect(nextFromShiny).toBe(false)
  expect(groups).toEqual([
    { buttons: chapter1.slice(0, 3).map(({ name }) => expect.stringContaining(name)), titleMatches: 1 },
    { buttons: [expect.stringContaining('Pathfinder test level')], titleMatches: 1 },
  ])
  expect(locked).toEqual({ chapter1Badge: false, chapter2Badge: false, reasons: ['Finish chapter 1 first'], disabled: true })
  expect(chapter3Reasons).toEqual(['Finish chapter 2 first'])
  expect(markers).toEqual({ normal: true, forced: true })
  expect(clearingTeaser).toEqual({
    text: copy.chapters.ch2.teaser, lines: 1, width: 320, visible: true, fits: true, modal: false,
  })
  expect(chapter1Save).toMatchObject({ stars: { 'ch1-01': 1, 'ch1-02': 1, 'ch1-03': 1 } })
  expect(unlocked).toEqual({ chapter1Badge: true, chapter2Badge: false, reasons: [], disabled: false })
  expect(reloaded).toEqual(unlocked)
  expect(openedFixture).toBe(true)
  expect(chapter2Badge).toBe(true)
})

it('unlocks real Chapter 2 after wins across tabs and previews a sign detour', { timeout: 10_000 }, async () => {
  const laterWins = Object.fromEntries(chapter1.slice(3).map(({ id }) => [id, 1] as const))
  const laterStars = Object.keys(laterWins).map(() => '★☆☆')
  const {
    firstSave, firstArrival, resultBackupReload, refreshedTab, editBackupReload,
    afterLoss, allCleared, clearingTeaser, replayTeaser, reopened, clearedReload,
    twoWinPicker, lockedBeforeClear, unlockedAfterClear, unlockedAfterReload, openedChapter2, signPreview,
    sealedOutcome, sealedExplanation,
  } = await commands.playInTwoTabs(laterWins, '3 of 3 stars')
  expect(firstSave).toEqual(saved('ch1-02', helloWorld))
  expect(firstArrival).toEqual({ stars: pickerStars('★★★'), current: [1], modal: false })
  expect(resultBackupReload).toEqual(firstArrival)
  expect(refreshedTab).toEqual(firstArrival)
  expect(editBackupReload).toEqual(firstArrival)
  expect(afterLoss).toEqual({ stars: pickerStars('★★★', '☆☆☆', '☆☆☆', ...laterStars), current: [1], modal: false })
  expect(twoWinPicker.stars).toEqual(pickerStars('★★★', '☆☆☆', '★★★', ...laterStars))
  expect(lockedBeforeClear).toBe(true)
  expect(allCleared).toEqual({
    ...saved(chapter2[0].id, { ...helloWorld, 'ch1-02': 3, 'ch1-03': 3, ...laterWins }),
    fails: { 'ch1-03': { total: 1, atLastSolve: 1 } },
  })
  expect(clearingTeaser).toBe(copy.chapters.ch2.teaser)
  expect(replayTeaser).toBe(false)
  expect(reopened).toEqual({
    stars: pickerStars('★★★', '★★★', '★★★', ...laterStars),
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
  expect(sealedExplanation).toBe('Sealed off at 0 credits')
})

const rightAngle = chapter1[3]
const rightAngleWin = {
  stars: '★★★',
  label: copy.stars.replace('{n}', '3'),
  bonus: expect.stringContaining(rightAngle.bonus!.caption),
  nextLabel: copy.actions.next,
  focus: 'next',
  focusInView: true,
}

it.each([
  { width: 375, height: 568 },
  { width: 375, height: 601 },
  { width: 412, height: 568 },
  { width: 414, height: 568 },
  { width: 414, height: 601 },
  { width: 428, height: 641 },
])(
  'upgrades a saved Right Angle score with the bonus in view at $width × $height', async (viewport) => {
    const { before, result, reloaded } = await commands.upgradeSavedStars(viewport, {
      'ch1-01': 3, 'ch1-02': 3, 'ch1-03': 3, 'ch1-04': 2,
    })
    expect(before.stars).toEqual(pickerStars('★★★', '★★★', '★★★', '★★☆'))
    expect(result).toEqual({ ...rightAngleWin, teaser: null })
    expect(reloaded).toMatchObject({ stars: pickerStars('★★★', '★★★', '★★★', '★★★'), label: rightAngleWin.label })
  },
)

it.each([
  { width: 412, height: 568 },
  { width: 414, height: 568 },
  { width: 414, height: 650 },
  { width: 1280, height: 568 },
  { width: 1280, height: 650 },
])(
  'fits Right Angle with the chapter-clear teaser at $width × $height', async (viewport) => {
    const otherWins = Object.fromEntries(chapter1.filter(({ id }) => id !== rightAngle.id).map(({ id }) => [id, 3] as const))
    const { before, result, reloaded } = await commands.upgradeSavedStars(viewport, otherWins)
    expect(before.stars).toEqual(pickerStars(...chapter1.map(({ id }) => id === rightAngle.id ? '☆☆☆' : '★★★')))
    expect(result).toEqual({ ...rightAngleWin, teaser: copy.chapters.ch2.teaser })
    expect(reloaded).toMatchObject({ stars: pickerStars(...chapter1.map(() => '★★★')), label: rightAngleWin.label })
  },
)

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
