import { expect, it, onTestFinished, vi } from 'vitest'
import { failedRuns, hintProgress, noHint } from './progress'
import { emptySave, loadSave, migrate, openStore, recordStars, SAVE_VERSION, type SaveData } from './save'

const levelIds = ['first', 'second', 'last'] as const
const key = 'reward-hacker:save'

function stubStorage() {
  const items = new Map<string, string>()
  return {
    getItem: (id: string) => items.get(id) ?? null,
    setItem: vi.fn((id: string, value: string) => { items.set(id, value) }),
  }
}

function stubIndexed(stored: unknown) {
  return {
    async read() { return stored },
    update: vi.fn(async (change: (raw: unknown) => SaveData | undefined) => {
      stored = change(stored) ?? stored
    }),
  }
}

async function seedStores(database: object, backup: object) {
  const localStorage = stubStorage()
  localStorage.setItem(key, JSON.stringify(backup))
  const { local } = await openStore({ localStorage })
  return { indexed: stubIndexed(database), local }
}

it('loads legacy stars and settings, leaving zero scores uncleared', async () => {
  const localStorage = stubStorage()
  const settings = { sound: false }
  const legacy = { stars: { first: 1, second: 0, last: 2, retired: 9 }, settings }
  localStorage.setItem(key, JSON.stringify(legacy))
  const save = await loadSave(await openStore({ localStorage }), levelIds)

  expect(save.data).toEqual({
    version: SAVE_VERSION, progress: { current: 'second' }, stars: { first: 1, last: 2, retired: 3 }, settings,
  })
})

it.each([undefined, { version: 1, progress: null, stars: {}, settings: {} }])(
  'starts fresh with an unreadable save %j', (raw) => {
    expect(migrate(raw, levelIds).data).toEqual(emptySave('first'))
  },
)

it('keeps the best stars and advances to the first uncleared level', () => {
  const outOfOrder = recordStars(emptySave('first'), 'second', 2, levelIds)
  const cleared = recordStars(outOfOrder, 'first', 1, levelIds)
  const improved = recordStars(cleared, 'first', 3, levelIds)
  const replayed = recordStars(improved, 'first', 2, levelIds)

  expect(outOfOrder.progress.current).toBe('first')
  expect(replayed).toEqual({
    version: SAVE_VERSION, progress: { current: 'last' }, stars: { first: 3, second: 2 }, settings: {},
  })
})

it('round-trips the current save through localStorage when opening IndexedDB throws', async () => {
  const open = vi.fn(() => { throw new Error('IndexedDB disabled') })
  const localStorage = stubStorage()
  const env = { indexedDB: { open }, localStorage }
  const settings = { sound: true, playback: { speed: 2 } }
  localStorage.setItem(key, JSON.stringify({ ...emptySave('first'), settings }))

  const save = await loadSave(await openStore(env), levelIds)
  await save.recordStars('first', 2)
  const stored = JSON.parse(localStorage.getItem(key)!)
  expect(stored).toEqual({ version: SAVE_VERSION, progress: { current: 'second' }, stars: { first: 2 }, settings })
  const reloaded = await loadSave(await openStore(env), levelIds)
  expect(reloaded.data).toEqual(stored)
})

it('recovers failed runs from the backup and keeps a solve reset when a stale backup returns', async () => {
  const localStorage = stubStorage()
  const backends = { ...await openStore({ localStorage }), indexed: stubIndexed(undefined) }
  const save = await loadSave(backends, levelIds)
  await save.recordStars('first', 3)
  await save.recordFail('second')
  backends.indexed.update.mockImplementationOnce(async (change) => {
    change(await backends.indexed.read())
    throw new Error('Transaction aborted')
  })
  await save.recordFail('first')
  expect((await backends.indexed.read() as SaveData).fails).toEqual({ second: { total: 1, atLastSolve: 0 } })
  const reloaded = await loadSave(backends, levelIds)
  expect(failedRuns(reloaded.data, 'first')).toBe(1)
  expect(failedRuns(reloaded.data, 'second')).toBe(1)
  expect(await backends.indexed.read()).toEqual(reloaded.data)

  localStorage.setItem.mockImplementationOnce(() => { throw new Error('Storage full') })
  await reloaded.recordStars('first', 1)
  const repaired = await loadSave(backends, levelIds)
  expect(repaired.data.stars.first).toBe(3)
  expect(failedRuns(repaired.data, 'first')).toBe(0)
  expect(failedRuns(repaired.data, 'second')).toBe(1)
  expect(JSON.parse(localStorage.getItem(key)!)).toEqual(repaired.data)
  await repaired.recordFail('first')
  expect(failedRuns(repaired.data, 'first')).toBe(1)
})

it.each(['indexed', 'local'] as const)('records every failure and resets a stale solve in the shared %s store', async (backend) => {
  const saved = recordStars(emptySave('first'), 'first', 3, levelIds)
  const localStorage = stubStorage()
  localStorage.setItem(key, JSON.stringify(saved))
  const backends = backend === 'indexed'
    ? { indexed: stubIndexed(saved), local: undefined }
    : await openStore({ localStorage })
  const open = () => loadSave(backends, levelIds)
  const [first, stale] = await Promise.all([open(), open()])

  await Promise.all([first.recordFail('first'), first.recordFail('first'), stale.recordFail('first')])
  expect(failedRuns((await open()).data, 'first')).toBe(3)
  await first.recordFail('first')
  await first.recordFail('first')
  const solution = [{ x: 1, y: 1, tile: 'sign' }] as const
  await first.recordHint('first', () => ({ nudges: 1, tiles: [], solution }))
  expect(hintProgress((await open()).data, 'first').solution).toEqual(solution)

  expect(await stale.recordStars('first', 3)).toEqual({ stars: 1, revealed: true })
  await first.refresh()
  expect(first.data.stars.first).toBe(3)
  expect(first.data.fails?.first).toEqual({ total: 5, atLastSolve: 5 })
  expect(hintProgress(first.data, 'first')).toBe(noHint)
})

it('drops malformed fail entries and clamps a solve marker above the total', () => {
  const fresh = emptySave('first')
  const raw = {
    ...fresh,
    fails: {
      first: { total: 5, atLastSolve: 3 },
      second: { total: 2, atLastSolve: 4 },
      missing: { total: 1 },
      negative: { total: 1, atLastSolve: -1 },
      fractional: { total: 1.5, atLastSolve: 0 },
      unsafe: { total: Number.MAX_SAFE_INTEGER + 1, atLastSolve: 0 },
      invalid: 0,
      invalidHint: { total: 4, atLastSolve: 0, hint: { nudges: 1, tiles: [{ tile: 'donut', x: 1, y: 0 }] } },
    },
  }
  expect(migrate(raw, levelIds).data).toEqual({
    ...fresh, fails: {
      first: { total: 5, atLastSolve: 3 },
      second: { total: 2, atLastSolve: 2 },
      invalidHint: { total: 4, atLastSolve: 0 },
    },
  })
  expect(migrate({ ...fresh, fails: [] }, levelIds).data).toEqual(fresh)
})

it.each([0, SAVE_VERSION])('replaces a stored skin while retaining v%i save data', async (version) => {
  const localStorage = stubStorage()
  const previous = {
    version, progress: { current: 'second' }, stars: { first: 3 },
    settings: { skin: 'alien', playback: { speed: 2 } },
  }
  localStorage.setItem(key, JSON.stringify(previous))

  const open = async () => loadSave(await openStore({ localStorage }), levelIds)
  const save = await open()
  await save.setSkin('classic')

  expect((await open()).data).toEqual({
    ...previous, version: SAVE_VERSION, settings: expect.objectContaining({ ...previous.settings, skin: 'classic' }),
  })
})

it('keeps the selection on a localStorage-only reload after writing to both stores', async () => {
  const localStorage = stubStorage()
  const indexed = stubIndexed(emptySave('first'))
  const backends = await openStore({ localStorage })
  const save = await loadSave({ ...backends, indexed }, levelIds)
  await save.setSkin('alien')

  expect(await indexed.read()).toMatchObject({ settings: { skin: 'alien' } })
  const reloaded = await loadSave(backends, levelIds)
  expect(reloaded.data).toMatchObject({ version: SAVE_VERSION, settings: { skin: 'alien' } })
})

it.each(['indexed', 'local'] as const)('restores the latest skin after a failed %s write', async (failure) => {
  const localStorage = stubStorage()
  const indexed = stubIndexed(recordStars({
    ...emptySave('first'), settings: { sound: false },
  }, 'first', 3, levelIds))
  localStorage.setItem(key, JSON.stringify({
    ...emptySave('first'), stars: { second: 2 }, settings: { playback: { speed: 2 } },
  }))
  const backends = { ...await openStore({ localStorage }), indexed }
  const save = await loadSave(backends, levelIds)
  const clock = vi.spyOn(Date, 'now').mockReturnValue(1_000)
  onTestFinished(() => { clock.mockRestore() })
  await save.setSkin('ghost')

  if (failure === 'indexed') {
    indexed.update.mockImplementationOnce(async (change) => {
      change(await indexed.read())
      throw new Error('Transaction aborted')
    })
  } else {
    localStorage.setItem.mockImplementationOnce(() => { throw new Error('Storage full') })
  }
  await save.setSkin('alien')
  const readBackup = () => JSON.parse(localStorage.getItem(key)!) as SaveData
  expect(await indexed.read()).toMatchObject({ settings: { skin: failure === 'indexed' ? 'ghost' : 'alien' } })
  expect(readBackup().settings.skin).toBe(failure === 'local' ? 'ghost' : 'alien')

  const reloaded = await loadSave(backends, levelIds)
  expect(reloaded.data).toEqual({
    version: SAVE_VERSION, progress: { current: 'last' }, stars: { first: 3, second: 2 },
    settings: expect.objectContaining({ skin: 'alien', sound: false, playback: { speed: 2 } }),
  })
  expect(await indexed.read()).toEqual(reloaded.data)
  expect(readBackup()).toEqual(reloaded.data)
})

it('keeps the better score when a stale localStorage session replays the same level', async () => {
  const env = { localStorage: stubStorage() }
  const first = await loadSave(await openStore(env), levelIds)
  const stale = await loadSave(await openStore(env), levelIds)

  await first.recordStars('first', 3)
  await stale.recordStars('first', 1)
  const reloaded = await loadSave(await openStore(env), levelIds)
  expect(reloaded.data.stars).toEqual({ first: 3 })
})

function blockedStorage(): never {
  throw new DOMException('Storage blocked', 'SecurityError')
}

it.each([
  ['getter', { get localStorage(): Storage { return blockedStorage() } }],
  ['methods', { localStorage: { getItem: blockedStorage, setItem: blockedStorage } }],
] as const)('uses memory when localStorage %s throws', async (_path, env) => {
  const save = await loadSave(await openStore(env), levelIds)
  await save.recordStars('first', 1)
  await save.refresh()
  expect(save.data.stars).toEqual({ first: 1 })
})

it('reads a full localStorage and keeps later wins in memory', async () => {
  const localStorage = stubStorage()
  const saved = recordStars(emptySave('first'), 'first', 2, levelIds)
  localStorage.setItem(key, JSON.stringify(saved))
  localStorage.setItem.mockImplementation(() => { throw new DOMException('Storage full', 'QuotaExceededError') })

  const save = await loadSave(await openStore({ localStorage }), levelIds)
  expect(save.data).toEqual(saved)
  await save.recordStars('second', 3)
  await save.recordStars('last', 1)
  expect(save.data.stars).toEqual({ first: 2, second: 3, last: 1 })
})

it.each([
  ['absent', undefined],
  ['current', { version: SAVE_VERSION, progress: { current: 'second' }, stars: { first: 3 }, settings: {} }],
  ['current with hints', {
    ...emptySave('first'), fails: { first: { total: 4, atLastSolve: 1, hint: { nudges: 1, tiles: [] } } },
  }],
] as const)('leaves %s saves alone on boot and refresh', async (_state, stored) => {
  const localStorage = stubStorage()
  if (stored !== undefined) localStorage.setItem(key, JSON.stringify(stored))
  localStorage.setItem.mockClear()
  const indexed = stubIndexed(stored)
  const save = await loadSave({ ...await openStore({ localStorage }), indexed }, levelIds)

  await save.refresh()

  expect(indexed.update).not.toHaveBeenCalled()
  expect(localStorage.setItem).not.toHaveBeenCalled()
})

it.each([
  ['boot', 0],
  ['boot', 1],
  ['refresh', 1],
] as const)('repairs a backup on %s with %i prior stars after a quota failure', async (entry, priorStars) => {
  const localStorage = stubStorage()
  const previous = priorStars === 0 ? undefined : {
    version: SAVE_VERSION, progress: { current: 'second' }, stars: { first: priorStars }, settings: {},
  }
  if (previous !== undefined) localStorage.setItem(key, JSON.stringify(previous))
  const backends = { ...await openStore({ localStorage }), indexed: stubIndexed(previous) }
  const save = await loadSave(backends, levelIds)
  const writer = await loadSave(backends, levelIds)
  const backupBeforeWin = localStorage.getItem(key)
  localStorage.setItem.mockImplementation(() => { throw new DOMException('Storage full', 'QuotaExceededError') })
  await writer.recordStars('first', 3)
  const win = { version: SAVE_VERSION, progress: { current: 'second' }, stars: { first: 3 }, settings: {} }
  expect(await backends.indexed.read()).toEqual(win)
  expect(localStorage.getItem(key)).toBe(backupBeforeWin)
  localStorage.setItem.mockReset()

  const repaired = entry === 'boot' ? await loadSave(backends, levelIds) : save
  if (entry === 'refresh') await save.refresh()

  expect(repaired.data).toEqual(win)
  expect(JSON.parse(localStorage.getItem(key) ?? 'null')).toEqual(win)
  const reloaded = await loadSave({ ...backends, indexed: undefined }, levelIds)
  expect(reloaded.data).toEqual(win)
})

it('repairs IndexedDB from localStorage without losing a concurrent win', async () => {
  const localStorage = stubStorage()
  const indexed = stubIndexed(undefined)
  const save = await loadSave({ ...await openStore({ localStorage }), indexed }, levelIds)
  const win = { version: SAVE_VERSION, progress: { current: 'second' }, stars: { first: 2 }, settings: {} }
  localStorage.setItem(key, JSON.stringify(win))
  const update = indexed.update.getMockImplementation()!
  indexed.update.mockImplementationOnce(async (change) => {
    // Another tab commits after the refresh read and before the repair.
    await update(() => ({ ...emptySave('first'), stars: { second: 3 } }))
    await update(change)
  })

  await save.refresh()

  const merged = { ...win, progress: { current: 'last' }, stars: { first: 2, second: 3 } }
  expect(await indexed.read()).toEqual(merged)
  expect(save.data).toEqual(merged)
})

it.each([
  ['indexed', false],
  ['local', false],
  ['indexed', true],
  ['local', true],
] as const)('preserves a newer %s save and merges competing settings (revised skin: %s)', async (source, revised) => {
  const localStorage = stubStorage()
  const olderSkin = revised ? { skin: 'classic', skinRevision: 2 } : { skin: 'classic' }
  const newerSkin = revised ? { skin: 'alien', skinRevision: 1 } : { skin: 'alien' }
  const newer = {
    version: SAVE_VERSION, progress: { current: 'second' }, stars: { first: 2 },
    fails: { second: { total: 4, atLastSolve: 1, hint: { nudges: 1, tiles: [] } } },
    settings: { ...newerSkin, sound: false, playback: { speed: 2 } },
  }
  const older = { ...emptySave('first'), settings: { ...olderSkin, sound: true, playback: { speed: 1 } } }
  const future = { ...newer, version: SAVE_VERSION + 1, chapters: { unlocked: 2 } }
  const original = JSON.stringify(future)
  const indexed = stubIndexed(source === 'indexed' ? future : older)
  localStorage.setItem(key, source === 'local' ? original : JSON.stringify(older))
  const { local } = await openStore({ localStorage })
  const save = await loadSave({ indexed, local }, levelIds)

  const compatible = { ...newer, settings: { ...newer.settings, ...(revised ? olderSkin : newerSkin) } }
  expect(save.data).toEqual(compatible)
  indexed.update.mockClear()
  localStorage.setItem.mockClear()
  await save.refresh()
  expect(indexed.update).not.toHaveBeenCalled()
  expect(localStorage.setItem).not.toHaveBeenCalled()
  await save.recordStars('second', 3)

  const localRaw = localStorage.getItem(key)
  const indexedRaw = await indexed.read()
  expect(source === 'indexed' ? JSON.stringify(indexedRaw) : localRaw).toBe(original)
  const healthy = source === 'indexed' ? { indexed: undefined, local } : { indexed, local: undefined }
  const win = {
    ...compatible, progress: { current: 'last' }, stars: { first: 2, second: 3 },
    fails: { second: { total: 4, atLastSolve: 4 } },
  }
  expect(source === 'indexed' ? JSON.parse(localRaw!) : indexedRaw).toEqual(win)
  expect((await loadSave(healthy, levelIds)).data).toEqual(win)
})

it.each((['indexed', 'local'] as const).flatMap((source) => [
  {
    source, name: 'repairs a skin conflict at equal stars',
    settings: { skin: 'classic' }, expected: { skin: 'alien' },
  },
  {
    source, name: 'keeps settings unique to the older save',
    settings: { skin: 'classic', sound: false }, expected: { skin: 'alien', sound: false },
  },
]))('$name with the newer save in $source', async ({ source, settings, expected }) => {
  const older = {
    ...emptySave('last'),
    stars: { first: 3, second: 3, retired1: 3, retired2: 3, retired3: 3 },
    settings,
  }
  const newer = { ...older, version: SAVE_VERSION + 1, settings: { skin: 'alien' } }
  const { indexed, local } = await seedStores(
    source === 'indexed' ? newer : older,
    source === 'local' ? newer : older,
  )

  const merged = { ...older, settings: expected }
  expect((await loadSave({ indexed, local }, levelIds)).data).toEqual(merged)
  const writable = source === 'indexed' ? { indexed: undefined, local } : { indexed, local: undefined }
  expect((await loadSave(writable, levelIds)).data).toEqual(merged)
})

const alienV1 = { ...emptySave('second'), stars: { first: 2 }, settings: { skin: 'alien' } }
const classicV0 = { stars: { first: 1 }, settings: { skin: 'classic' } }
const equalProgress = { ...emptySave('last'), stars: { first: 3, second: 3 } }
const equalAlien = { ...equalProgress, settings: { skin: 'alien' } }
const equalClassic = { ...equalProgress, settings: { skin: 'classic' } }

it.each([
  {
    name: 'keeps the v1 skin over an unversioned IndexedDB save',
    database: classicV0, backup: alienV1, expected: alienV1,
  },
  {
    name: 'keeps the v1 skin over an unversioned localStorage save',
    database: alienV1, backup: classicV0, expected: alienV1,
  },
  // IndexedDB is the incoming save in refresh, so it wins version ties.
  {
    name: 'breaks an equal-version skin tie toward IndexedDB (Alien)',
    database: equalAlien, backup: equalClassic, expected: equalAlien,
  },
  {
    name: 'breaks an equal-version skin tie toward IndexedDB (Classic)',
    database: equalClassic, backup: equalAlien, expected: equalClassic,
  },
])('$name', async ({ database, backup, expected }) => {
  const { indexed, local } = await seedStores(database, backup)

  expect((await loadSave({ indexed, local }, levelIds)).data).toEqual(expected)
  expect((await loadSave({ indexed, local: undefined }, levelIds)).data).toEqual(expected)
  expect((await loadSave({ indexed: undefined, local }, levelIds)).data).toEqual(expected)
})
