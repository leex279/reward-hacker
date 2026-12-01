import { URL } from 'node:url'

// Decimal MB, per docs/spec.md §8 and ADR 0001.
export const BOOT_GZIP_BUDGET = 1_000_000
export const TOTAL_BUDGET = 3_000_000

export function bootAssets(html: string): string[] {
  const files = new Set<string>()
  const tags = /<!--[\s\S]*?-->|<(script|link)\s+((?:[^>"']|"[^"]*"|'[^']*')*)>/gi
  const attributes = /([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s]+))/g

  for (const [, tag, attrs] of html.matchAll(tags)) {
    if (attrs === undefined) continue
    const urlAttribute = tag?.toLowerCase() === 'script' ? 'src' : 'href'
    for (const [, name, doubleQuoted, singleQuoted, unquoted] of attrs.matchAll(attributes)) {
      if (name?.toLowerCase() !== urlAttribute) continue
      const reference = (doubleQuoted ?? singleQuoted ?? unquoted ?? '').trim()
      if (/^(?:[a-z][a-z\d+.-]*:|[\\/]{2})/i.test(reference)) break

      const file = new URL(reference, 'https://dist.invalid/').pathname.slice(1)
      if (file !== '') files.add(file)
      break
    }
  }
  return [...files]
}

export function checkBudgets({ bootGzip, total }: { bootGzip: number; total: number }): string[] {
  const errors: string[] = []
  if (bootGzip > BOOT_GZIP_BUDGET) {
    errors.push(`boot slice (gzip) exceeds its budget by ${bootGzip - BOOT_GZIP_BUDGET} B`)
  }
  if (total > TOTAL_BUDGET) {
    errors.push(`total exceeds its budget by ${total - TOTAL_BUDGET} B`)
  }
  return errors
}

export function formatSize(bytes: number): string {
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(2)} MB`
  if (bytes >= 1_000) return `${(bytes / 1_000).toFixed(2)} kB`
  return `${bytes} B`
}
