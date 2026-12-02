import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, posix, resolve } from 'node:path'
import { URL } from 'node:url'
import { gzipSync } from 'node:zlib'
import { chromium } from 'playwright'
import { preview } from 'vite'

// Decimal MB, per docs/spec.md §8 and ADR 0001.
export const BOOT_GZIP_BUDGET = 1_000_000
export const TOTAL_BUDGET = 3_000_000

const viewports = [
  { name: 'phone', viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true },
  { name: 'desktop', viewport: { width: 1280, height: 800 } },
]

type BootMeasurement = { viewport: string; files: string[]; gzip: number }

export async function measureBoot(dir: string): Promise<BootMeasurement[]> {
  const outDir = resolve(dir)
  const server = await preview({
    root: dirname(outDir),
    configFile: false,
    build: { outDir },
    preview: { host: '127.0.0.1', port: 0, strictPort: true },
    logLevel: 'silent',
  })

  try {
    const address = server.resolvedUrls?.local[0]
    if (address === undefined) throw new Error('Vite preview has no local URL')
    const url = new URL(address)
    const browser = await chromium.launch()
    try {
      const measurements: BootMeasurement[] = []
      for (const { name, ...options } of viewports) {
        const context = await browser.newContext(options)
        try {
          const page = await context.newPage()
          const paths = new Set<string>()
          page.on('request', (request) => {
            const target = new URL(request.url())
            if (target.protocol === url.protocol && target.origin === url.origin) paths.add(target.pathname)
          })
          await page.goto(address, { waitUntil: 'networkidle', timeout: 30_000 })

          const files = new Set<string>()
          let gzip = 0
          for (const path of paths) {
            const decoded = decodeURIComponent(path).replaceAll('\\', '/')
            const file = posix.normalize(decoded).slice(1) || 'index.html'
            const fullPath = join(outDir, file)
            if (files.has(file) || !statSync(fullPath, { throwIfNoEntry: false })?.isFile()) continue
            files.add(file)
            gzip += gzipSync(readFileSync(fullPath), { level: 9 }).length
          }
          measurements.push({ viewport: name, files: [...files].sort(), gzip })
        } finally {
          await context.close()
        }
      }
      return measurements
    } finally {
      await browser.close()
    }
  } finally {
    await server.close()
  }
}

export function totalSize(dir: string): number {
  let total = 0
  for (const entry of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (entry.isFile()) total += statSync(join(entry.parentPath, entry.name)).size
  }
  return total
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
