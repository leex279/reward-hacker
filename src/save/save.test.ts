import { expect, it, vi } from 'vitest'
import { chapters, levels } from '../sim/levels'
import { isUnlocked } from './progress'
import { emptySave, loadSave, migrate, openStore, recordStars, SAVE_VERSION } from './save'

const levelIds = ['first', 'second', 'last'] as const
const key = 'reward-hacker:save'

function stubStorage() {
  const items = new Map<string, string>()
  return {
    getItem: (id: string) => items.get(id) ?? null,
    setItem: vi.fn((id: string, value: string) => { items.set(id, value) }),
  }
}

it('loads legacy stars and settings, leaving zero scores uncleared', async () => {
  const localStorage = stubStorage()
  const settings = { sound: false }
  const legacy = { stars: { first: 3, second: 0, last: 2, retired: 9 }, settings }
  localStorage.setItem(key, JSON.stringify(legacy))
  const save = await loadSave(await openStore({ localStorage }), levelIds)

  expect(save.data).toEqual({
    version: SAVE_VERSION, progress: { current: 'second' }, stars: { first: 3, last: 2, retired: 3 }, settings,
  })
})

const clearedStars = { 'ch1-01': 3, 'ch1-02': 1, 'ch1-03': 2 }
const clearedProgress = { current: 'ch1-03' }
const settings = { sound: false }

it.each([
  ['unversioned', { stars: clearedStars, settings }],
  ['v1', { version: 1, progress: clearedProgress, stars: clearedStars, settings }],
] as const)('restores a cleared chapter from a %s save', async (_description, payload) => {
  const localStorage = stubStorage()
  localStorage.setItem(key, JSON.stringify(payload))
  const save = await loadSave(await openStore({ localStorage }), levels.map(({ id }) => id))

  expect(save.data).toEqual({ version: 1, progress: clearedProgress, stars: clearedStars, settings })
  expect(isUnlocked(chapters, 1, save.data.stars)).toBe(true)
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
