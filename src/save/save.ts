import type { StarResult } from '../sim/stars'

export const SAVE_VERSION = 1
type EarnedStars = Exclude<StarResult['stars'], 0>
type JsonRecord = Record<string, unknown>

export type SaveData = {
  version: typeof SAVE_VERSION
  progress: { current: string }
  stars: Record<string, EarnedStars>
  settings: JsonRecord
}

export function emptySave(firstLevelId: string): SaveData {
  return { version: SAVE_VERSION, progress: { current: firstLevelId }, stars: {}, settings: {} }
}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function versionOf(raw: JsonRecord): number | undefined {
  const { version = 0 } = raw
  return typeof version === 'number' && Number.isSafeInteger(version) && version >= 0 ? version : undefined
}

function currentLevel(levelIds: readonly string[], stars: SaveData['stars']): string {
  return levelIds.find((id) => !Object.hasOwn(stars, id)) ?? levelIds.at(-1)!
}

const migrations: readonly ((raw: JsonRecord, levelIds: readonly string[]) => JsonRecord)[] = [
  // Version 0 accepts the unversioned stars map.
  (raw, levelIds) => {
    const stars = Object.fromEntries(
      Object.entries(isRecord(raw.stars) ? raw.stars : {}).flatMap(([id, count]) => {
        if (typeof count !== 'number' || !Number.isFinite(count)) return []
        const clamped = Math.max(1, Math.min(3, Math.floor(count))) as EarnedStars
        return [[id, clamped] as const]
      }),
    )
    return {
      version: 1,
      progress: { current: currentLevel(levelIds, stars) },
      stars,
      settings: isRecord(raw.settings) ? raw.settings : {},
    }
  },
]

export function migrate(raw: unknown, levelIds: readonly string[]): SaveData {
  const fallback = emptySave(levelIds[0]!)
  if (!isRecord(raw)) return fallback
  const start = versionOf(raw)
  if (start === undefined) return fallback

  let data = raw
  for (let version = start; version < SAVE_VERSION; version++) {
    data = migrations[version]!(data, levelIds)
  }
  const { progress, stars, settings } = data
  if (isRecord(progress) && typeof progress.current === 'string' && isRecord(settings) && isRecord(stars) &&
      Object.values(stars).every((count) => count === 1 || count === 2 || count === 3)) {
    return data as SaveData
  }
  return fallback
}

export function recordStars(
  save: SaveData, levelId: string, earned: EarnedStars, levelIds: readonly string[],
): SaveData {
  if ((save.stars[levelId] ?? 0) >= earned) return save
  const stars = { ...save.stars, [levelId]: earned }
  return { ...save, stars, progress: { ...save.progress, current: currentLevel(levelIds, stars) } }
}

export function totalStars(save: SaveData): number {
  return Object.values(save.stars).reduce((total, count) => total + count, 0)
}

export interface SaveStore {
  load(): Promise<unknown>
  save(data: SaveData): Promise<void>
}

type Backend = { data: unknown; write(data: SaveData): Promise<void> }
type LocalStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
type IndexedDB = Pick<IDBFactory, 'open'>
type StorageEnvironment = { indexedDB?: IndexedDB; localStorage?: LocalStorage }

const STORE = 'save'
const SAVE_KEY = 'save'
const LOCAL_KEY = 'reward-hacker:save'

async function idbStore(factory: IndexedDB): Promise<Backend> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = factory.open('reward-hacker', 1)
    request.onupgradeneeded = () => { request.result.createObjectStore(STORE) }
    request.onerror = () => reject(request.error)
    request.onsuccess = () => resolve(request.result)
    request.onblocked = () => {
      request.onsuccess = () => request.result.close()
      reject(new Error('Save database is blocked'))
    }
  })
  db.onversionchange = () => db.close()

  function transact<T>(operation: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite')
      tx.onabort = () => reject(tx.error)
      const request = operation(tx.objectStore(STORE))
      tx.oncomplete = () => resolve(request.result)
    }).catch((error: unknown) => {
      db.close()
      throw error
    })
  }

  const data: unknown = await transact((store) => {
    store.put(null, 'probe')
    store.delete('probe')
    return store.get(SAVE_KEY)
  })
  return { data, async write(save) { await transact((store) => store.put(save, SAVE_KEY)) } }
}

function localStore(storage: LocalStorage): Backend {
  const probe = `${LOCAL_KEY}:probe`
  storage.setItem(probe, '1')
  storage.removeItem(probe)
  const json = storage.getItem(LOCAL_KEY)
  let data: unknown
  if (json !== null) {
    try { data = JSON.parse(json) } catch { /* Start fresh if the stored JSON is unreadable. */ }
  }
  return { data, async write(save) { storage.setItem(LOCAL_KEY, JSON.stringify(save)) } }
}

export async function openStore(env: StorageEnvironment = globalThis): Promise<SaveStore> {
  let backend: Backend | undefined
  try {
    const factory = env.indexedDB
    if (factory !== undefined) backend = await idbStore(factory)
  } catch { /* Try localStorage. */ }

  if (backend === undefined) {
    try {
      const storage = env.localStorage
      if (storage !== undefined) backend = localStore(storage)
    } catch { /* Keep the save in memory. */ }
  }

  let data = backend?.data
  // Even an incompatible future save stays intact on disk.
  if (isRecord(data) && (versionOf(data) ?? 0) > SAVE_VERSION) backend = undefined

  return {
    async load() { return data },
    async save(next) {
      data = next
      try { await backend?.write(next) } catch { backend = undefined }
    },
  }
}

export async function loadSave(store: SaveStore, levelIds: readonly string[]): Promise<SaveData> {
  return migrate(await store.load(), levelIds)
}
