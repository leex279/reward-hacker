import { expect, it, vi } from 'vitest'
import { emptySave, loadSave, migrate, openStore, recordStars, SAVE_VERSION, totalStars } from './save'

const levelIds = ['first', 'second', 'last'] as const
const key = 'reward-hacker:save'

function stubStorage() {
  const items = new Map<string, string>()
  return {
    getItem: (id: string) => items.get(id) ?? null,
    setItem: vi.fn((id: string, value: string) => { items.set(id, value) }),
    removeItem: (id: string) => { items.delete(id) },
  }
}

it('migrates an unversioned save with all its stars and settings intact', () => {
  const settings = { sound: false }
  const legacy = { stars: { first: 3, last: 2, retired: 9 }, settings }

  expect(migrate(legacy, levelIds)).toEqual({
    version: SAVE_VERSION, progress: { current: 'second' }, stars: { first: 3, last: 2, retired: 3 }, settings,
  })
})

it.each([undefined, '{', { version: 1, progress: null, stars: {}, settings: {} }])(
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
  expect(totalStars(replayed)).toBe(5)
})

it('round-trips the current save through localStorage when opening IndexedDB throws', async () => {
  const open = vi.fn(() => { throw new Error('IndexedDB disabled') })
  const localStorage = stubStorage()
  const env = { indexedDB: { open }, localStorage }
  const save = {
    ...recordStars(emptySave('first'), 'first', 2, levelIds),
    settings: { sound: true, playback: { speed: 2 } },
  }

  await (await openStore(env)).save(save)
  const reloaded = await openStore(env)
  expect(open).toHaveBeenCalledTimes(2)
  expect(await loadSave(reloaded, levelIds)).toEqual(save)
})

it('uses memory when accessing localStorage throws', async () => {
  const store = await openStore({
    get localStorage(): Storage { throw new Error('localStorage disabled') },
  })
  const save = recordStars(emptySave('first'), 'first', 1, levelIds)
  await store.save(save)
  expect(await loadSave(store, levelIds)).toEqual(save)
})

it('skips localStorage if the write probe fails', async () => {
  const localStorage = stubStorage()
  localStorage.setItem.mockImplementationOnce(() => { throw new Error('Storage quota reached') })
  const store = await openStore({ localStorage })
  const save = recordStars(emptySave('first'), 'first', 2, levelIds)

  await store.save(save)
  expect(await store.load()).toEqual(save)
  expect(localStorage.getItem(key)).toBeNull()
})

it('keeps the latest save in memory after a later write fails', async () => {
  const localStorage = stubStorage()
  const store = await openStore({ localStorage })
  const save = recordStars(emptySave('first'), 'first', 2, levelIds)
  localStorage.setItem.mockImplementationOnce(() => { throw new Error('Storage stopped accepting writes') })
  await store.save(save)
  const later = recordStars(save, 'second', 3, levelIds)
  await store.save(later)

  expect(await store.load()).toEqual(later)
  expect(localStorage.getItem(key)).toBeNull()
})

it('reads a compatible future version and preserves future data on disk', async () => {
  const localStorage = stubStorage()
  const future = { ...emptySave('first'), version: SAVE_VERSION + 1, chapters: { unlocked: 2 } }
  localStorage.setItem(key, JSON.stringify(future))
  const store = await openStore({ localStorage })
  const save = await loadSave(store, levelIds)

  expect(save).toEqual(future)
  await store.save(recordStars(save, 'first', 3, levelIds))
  expect(localStorage.getItem(key)).toBe(JSON.stringify(future))
})
