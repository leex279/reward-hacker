import { isPlacement, type Placement } from '../sim/level'
import { awardStars, type EarnedStars } from '../sim/stars'
import { failedRuns, hintProgress } from './progress'

export const SAVE_VERSION = 1
type JsonRecord = Record<string, unknown>
export type HintProgress = {
  readonly nudges: number
  readonly tiles: readonly Placement[]
  readonly solution?: readonly Placement[]
}
type FailCount = { total: number; atLastSolve: number; hint?: HintProgress }
type RecordedWin = { stars: EarnedStars; revealed: boolean }

export type SaveData = {
  version: typeof SAVE_VERSION
  progress: { current: string }
  stars: Record<string, EarnedStars>
  settings: JsonRecord
  fails?: Record<string, FailCount>
}

type VersionedSave = { sourceVersion: number; data: SaveData }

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

function isCounter(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

function isPlacements(value: unknown): value is readonly Placement[] {
  return Array.isArray(value) && Array.from(value).every(isPlacement)
}

function isHintProgress(value: unknown): value is HintProgress {
  return isRecord(value) && isCounter(value.nudges) && isPlacements(value.tiles) &&
    (value.solution === undefined || isPlacements(value.solution))
}

function readFails(value: unknown): SaveData['fails'] {
  if (!isRecord(value)) return
  const entries = Object.entries(value)
  const clean = entries.flatMap(([id, count]) => {
    if (!isRecord(count) || !isCounter(count.total) || !isCounter(count.atLastSolve)) return []
    const { total, atLastSolve, hint } = count
    const validHint = isHintProgress(hint) && total > atLastSolve
    if (atLastSolve <= total && (hint === undefined || validHint)) return [[id, count] as const]
    return [[id, { total, atLastSolve: Math.min(total, atLastSolve), ...(validHint ? { hint } : {}) }] as const]
  })
  return (clean.length === entries.length && clean.every(([, count], index) => count === entries[index]![1])
    ? value : Object.fromEntries(clean)) as SaveData['fails']
}

function currentLevel(levelIds: readonly string[], stars: SaveData['stars']): string {
  return levelIds.find((id) => !Object.hasOwn(stars, id)) ?? levelIds.at(-1)!
}

const migrations: readonly ((raw: JsonRecord, levelIds: readonly string[]) => JsonRecord)[] = [
  // Version 0 accepts the unversioned stars map.
  (raw, levelIds) => {
    const stars = Object.fromEntries(
      Object.entries(isRecord(raw.stars) ? raw.stars : {}).flatMap(([id, count]) => {
        if (typeof count !== 'number' || !Number.isFinite(count) || count <= 0) return []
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

export function migrate(raw: unknown, levelIds: readonly string[]): VersionedSave {
  const fallback = { sourceVersion: 0, data: emptySave(levelIds[0]!) }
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
    const fails = readFails(data.fails)
    if (start > SAVE_VERSION || fails !== data.fails) {
      data = start > SAVE_VERSION
        ? { version: SAVE_VERSION, progress: { current: progress.current }, stars, settings }
        : { ...data }
      if (fails === undefined) delete data.fails
      else data.fails = fails
    }
    return { sourceVersion: start, data: data as SaveData }
  }
  return fallback
}

export function recordStars(
  save: SaveData, levelId: string, earned: EarnedStars, levelIds: readonly string[],
): SaveData {
  const scored = withStars(save, { [levelId]: earned }, levelIds)
  const count = save.fails?.[levelId]
  return count === undefined || count.atLastSolve === count.total
    ? scored : withFailCount(scored, levelId, { total: count.total, atLastSolve: count.total })
}

function withStars(save: SaveData, earned: SaveData['stars'], levelIds: readonly string[]): SaveData {
  const improvements = Object.entries(earned).filter(([id, count]) =>
    !Object.hasOwn(save.stars, id) || count > save.stars[id]!,
  )
  const stars = improvements.length ? { ...save.stars, ...Object.fromEntries(improvements) } : save.stars
  const current = currentLevel(levelIds, stars)
  return stars === save.stars && current === save.progress.current
    ? save
    : { ...save, stars, progress: { ...save.progress, current } }
}

function recordFail(save: SaveData, levelId: string): SaveData {
  const count = save.fails?.[levelId] ?? { total: 0, atLastSolve: 0 }
  return withFailCount(save, levelId, { ...count, total: Math.min(count.total + 1, Number.MAX_SAFE_INTEGER) })
}

function withFailCount(save: SaveData, levelId: string, count: FailCount): SaveData {
  return { ...save, fails: { ...save.fails, [levelId]: count } }
}

function hintStage(hint: HintProgress | undefined): number {
  if (hint === undefined) return 0
  return hint.solution === undefined ? hint.nudges + hint.tiles.length : Infinity
}

function withFails(save: SaveData, incoming: SaveData['fails']): SaveData {
  // Merge replicas for recovery. Player actions update the latest counts in the write transaction.
  const changes = Object.entries(incoming ?? {}).flatMap(([id, count]) => {
    const previous = save.fails?.[id]
    if (previous === undefined) return [[id, count] as const]
    const total = Math.max(previous.total, count.total)
    const atLastSolve = Math.max(previous.atLastSolve, count.atLastSolve)
    // A solve starts a new ladder. Within it, keep the furthest rung reached.
    const useIncoming = count.atLastSolve > previous.atLastSolve ||
      (count.atLastSolve === previous.atLastSolve && hintStage(count.hint) > hintStage(previous.hint))
    const hint = useIncoming ? count.hint : previous.hint
    return previous.total === total && previous.atLastSolve === atLastSolve && previous.hint === hint
      ? [] : [[id, { total, atLastSolve, ...(hint === undefined ? {} : { hint }) }] as const]
  })
  return changes.length === 0 ? save : { ...save, fails: { ...save.fails, ...Object.fromEntries(changes) } }
}

function skinRevision(settings: JsonRecord): number {
  const revision = settings.skinRevision
  return typeof settings.skin === 'string' && typeof revision === 'number' && Number.isSafeInteger(revision) && revision > 0
    ? revision
    : 0
}

function hasNewerSkin(candidate: JsonRecord, current: JsonRecord): boolean {
  const later = skinRevision(candidate)
  const earlier = skinRevision(current)
  // Independent tabs can pick in the same millisecond. Use the same winner in both stores.
  return later > earlier || (later > 0 && later === earlier && String(candidate.skin) > String(current.skin))
}

function sameSetting(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true
  if (typeof left !== 'object' || typeof right !== 'object') return false
  // Each browser store deserializes nested settings independently.
  try { return JSON.stringify(left) === JSON.stringify(right) } catch { return false }
}

function mergeSaves(base: VersionedSave, incoming: VersionedSave, levelIds: readonly string[]): VersionedSave {
  // Keep the base object for the write check. Incoming settings break version ties.
  const [primary, secondary] = incoming.sourceVersion >= base.sourceVersion ? [incoming, base] : [base, incoming]
  const first = primary.data.settings
  const second = secondary.data.settings
  const newerSkin = hasNewerSkin(second, first)
    ? { skin: second.skin, skinRevision: second.skinRevision }
    : undefined
  const settings = { ...second, ...first, ...newerSkin }
  const { data } = base
  const changed = Object.entries(settings).some(([key, value]) =>
    !Object.hasOwn(data.settings, key) || !sameSetting(data.settings[key], value),
  )
  const scored = withStars(changed ? { ...data, settings } : data, incoming.data.stars, levelIds)
  return { sourceVersion: primary.sourceVersion, data: withFails(scored, incoming.data.fails) }
}

export interface SaveStore {
  readonly data: SaveData
  refresh(): Promise<void>
  recordFail(levelId: string): Promise<void>
  recordHint(levelId: string, take: (hint: HintProgress, fails: number) => HintProgress): Promise<void>
  recordStars(levelId: string, earned: EarnedStars): Promise<RecordedWin>
  setSkin(id: string): Promise<void>
}

type Update = (raw: unknown) => SaveData | undefined
type Change = (data: SaveData) => SaveData
type Backend = { read(): Promise<unknown>; update(change: Update): Promise<void> }
type Backends = { indexed: Backend | undefined; local: Backend | undefined }
type LocalStorage = Pick<Storage, 'getItem' | 'setItem'>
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

  function transact(change?: Update): Promise<unknown> {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, change === undefined ? 'readonly' : 'readwrite')
      tx.onabort = () => reject(tx.error)
      const table = tx.objectStore(STORE)
      const request = table.get(SAVE_KEY)
      if (change !== undefined) {
        request.onsuccess = () => {
          try {
            // Read and apply the update under the same write transaction's lock.
            const next = change(request.result)
            if (next !== undefined) table.put(next, SAVE_KEY)
          } catch (error) {
            reject(error)
            tx.abort()
          }
        }
      }
      tx.oncomplete = () => resolve(request.result)
    })
  }

  return { read: () => transact(), async update(change) { await transact(change) } }
}

function localStore(storage: LocalStorage): Backend {
  function read(): unknown {
    const json = storage.getItem(LOCAL_KEY)
    if (json === null) return undefined
    try { return JSON.parse(json) } catch { return undefined }
  }
  return {
    async read() { return read() },
    async update(change) {
      const next = change(read())
      if (next !== undefined) storage.setItem(LOCAL_KEY, JSON.stringify(next))
    },
  }
}

export async function openStore(env: StorageEnvironment = globalThis): Promise<Backends> {
  let indexed: Backend | undefined
  let local: Backend | undefined
  try {
    const factory = env.indexedDB
    if (factory !== undefined) indexed = await idbStore(factory)
  } catch { /* An unavailable database includes asynchronous open errors. */ }
  try {
    const storage = env.localStorage
    if (storage !== undefined) local = localStore(storage)
  } catch { /* The property itself may be blocked. */ }
  return { indexed, local }
}

async function read(backend: Backend | undefined): Promise<unknown> {
  try { return await backend?.read() } catch { return undefined }
}

export async function loadSave({ indexed, local }: Backends, levelIds: readonly string[]): Promise<SaveStore> {
  let save = migrate(undefined, levelIds)
  let pending = Promise.resolve()

  function serial<T>(work: () => Promise<T>): Promise<T> {
    const result = pending.then(work)
    pending = result.then(() => {}, () => {})
    return result
  }

  function writable(raw: unknown): boolean {
    return !isRecord(raw) || (versionOf(raw) ?? 0) <= SAVE_VERSION
  }

  function needsWrite(raw: unknown, stored: VersionedSave, data: SaveData): boolean {
    // An absent record already represents an empty save.
    return data !== (raw === undefined ? stored.data : raw)
  }

  async function persist(backend: Backend | undefined, change?: Change): Promise<boolean> {
    if (backend === undefined) return false
    let updated: SaveData | undefined
    try {
      await backend.update((raw) => {
        const stored = migrate(raw, levelIds)
        save = mergeSaves(stored, save, levelIds)
        if (!writable(raw)) return
        updated = change?.(save.data) ?? save.data
        return needsWrite(raw, stored, updated) ? updated : undefined
      })
    } catch { return false }
    if (updated === undefined) return false
    save.data = updated
    return true
  }

  function commit(change: Change): Promise<void> {
    return serial(async () => {
      // Include progress from a session that could only write the backup.
      save = mergeSaves(save, migrate(await read(local), levelIds), levelIds)
      if (await persist(indexed, change)) await persist(local)
      else if (!await persist(local, change)) save.data = change(save.data)
    })
  }

  async function refresh(): Promise<void> {
    const [indexedRaw, localRaw] = await Promise.all([read(indexed), read(local)])
    const stored = migrate(indexedRaw, levelIds)
    const backup = migrate(localRaw, levelIds)
    const recovered = mergeSaves(backup, stored, levelIds)
    save = mergeSaves(save, recovered, levelIds)
    // Check the snapshots first. Persist merges again against the record it would replace.
    for (const [backend, raw, snapshot] of [[indexed, indexedRaw, stored], [local, localRaw, backup]] as const) {
      save = mergeSaves(snapshot, save, levelIds)
      if (writable(raw) && needsWrite(raw, snapshot, save.data)) await persist(backend)
    }
  }

  await refresh()
  return {
    get data() { return save.data },
    refresh: () => serial(refresh),
    recordFail: (levelId) => commit((data) => recordFail(data, levelId)),
    recordHint(levelId, take) {
      return commit((data) => {
        const count = data.fails?.[levelId]
        if (count === undefined) return data
        const current = hintProgress(data, levelId)
        const hint = take(current, failedRuns(data, levelId))
        return hint === current ? data : withFailCount(data, levelId, { ...count, hint })
      })
    },
    async recordStars(levelId, earned) {
      let win!: RecordedWin
      await commit((data) => {
        const revealed = hintProgress(data, levelId).solution !== undefined
        win = { stars: awardStars(earned, revealed), revealed }
        return recordStars(data, levelId, win.stars, levelIds)
      })
      return win
    },
    setSkin(id) {
      return commit((data) => {
        const revision = Math.max(Date.now(), skinRevision(data.settings) + 1)
        return { ...data, settings: { ...data.settings, skin: id, skinRevision: revision } }
      })
    },
  }
}
