export class LevelError extends Error {
  override readonly name = 'LevelError'
}

type JsonObject = Record<string, unknown>

export function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function readObject(value: unknown, field: string): JsonObject {
  if (!isObject(value)) throw new LevelError(`${field} must be an object`)
  return value
}

export function readArray(value: unknown, field: string): readonly unknown[] {
  if (!Array.isArray(value)) throw new LevelError(`${field} must be an array`)
  return value
}

export function readText(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new LevelError(`${field} must be a non-empty string`)
  }
  return value
}

export function checkKeys(object: JsonObject, keys: readonly string[], field: string): void {
  const key = Object.keys(object).find((key) => !keys.includes(key))
  if (key !== undefined) throw new LevelError(`${field}: unknown key "${key}"`)
}

export function isInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value)
}
