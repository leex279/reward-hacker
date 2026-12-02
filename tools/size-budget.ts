import { posix } from 'node:path'
import { URL } from 'node:url'

// Decimal MB, per docs/spec.md §8 and ADR 0001.
export const BOOT_GZIP_BUDGET = 1_000_000
export const TOTAL_BUDGET = 3_000_000

const buildRoot = new URL('https://dist.invalid/')
const startupLinks = new Set(['stylesheet', 'modulepreload', 'preload', 'icon'])

function localAsset(reference: string | undefined, source = buildRoot): string | undefined {
  const value = reference?.trim()
  if (!value || /^(?:[a-z][a-z\d+.-]*:|[\\/]{2}|[?#])/i.test(value)) return

  const { pathname } = new URL(value, source)
  const decoded = decodeURIComponent(pathname).replaceAll('\\', '/')
  return posix.normalize(decoded).slice(1) || undefined
}

export function bootAssets(html: string): string[] {
  const files = new Set<string>()
  const tags = /<!--[\s\S]*?-->|<(script|link|img)\s+((?:[^>"']|"[^"]*"|'[^']*')*)>/gi
  const attributes = /([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s]+))/g

  for (const [, tag, attrs] of html.matchAll(tags)) {
    if (tag === undefined || attrs === undefined) continue
    const element = tag.toLowerCase()
    const values = new Map(Array.from(attrs.matchAll(attributes), ([, name, doubleQuoted, singleQuoted, unquoted]) =>
      [name?.toLowerCase(), doubleQuoted ?? singleQuoted ?? unquoted ?? ''],
    ))

    const isLink = element === 'link'
    const relations = values.get('rel')?.toLowerCase().split(/\s+/)
    if (isLink && !relations?.some((rel) => startupLinks.has(rel))) continue
    if (element === 'img' && values.get('loading')?.trim().toLowerCase() === 'lazy') continue

    const file = localAsset(values.get(isLink ? 'href' : 'src'))
    if (file !== undefined) files.add(file)
  }
  return [...files]
}

export function cssAssets(css: string, stylesheet: string): string[] {
  const source = new URL(stylesheet.split('/').map(encodeURIComponent).join('/'), buildRoot)
  const urls = /\/\*[\s\S]*?\*\/|"[^"]*"|'[^']*'|\burl\(\s*(?:"([^"]*)"|'([^']*)'|([^\s)]+))\s*\)/gi
  const files: string[] = []
  for (const [, doubleQuoted, singleQuoted, unquoted] of css.matchAll(urls)) {
    const file = localAsset(doubleQuoted ?? singleQuoted ?? unquoted, source)
    if (file !== undefined) files.push(file)
  }
  return files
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
