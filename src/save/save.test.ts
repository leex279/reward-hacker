import { expect, it, onTestFinished, vi } from 'vitest'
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

function stubIndexed(stored: SaveData) {
  return {
    async read() { return stored },
    update: vi.fn(async (change: (raw: unknown) => SaveData | undefined) => {
      stored = change(stored) ?? stored
    }),
  }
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
    expect(migrate(raw, levelIds)).toEqual(emptySave('first'))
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

  expect((await indexed.read()).settings.skin).toBe('alien')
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
  expect((await indexed.read()).settings.skin).toBe(failure === 'indexed' ? 'ghost' : 'alien')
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

it('reads a compatible future version and preserves future data on disk', async () => {
  const localStorage = stubStorage()
  const future = { ...emptySave('first'), version: SAVE_VERSION + 1, chapters: { unlocked: 2 } }
  localStorage.setItem(key, JSON.stringify(future))
  const save = await loadSave(await openStore({ localStorage }), levelIds)

  expect(save.data).toEqual(future)
  await save.recordStars('first', 3)
  expect(localStorage.getItem(key)).toBe(JSON.stringify(future))
})
