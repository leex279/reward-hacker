import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { BOOT_GZIP_BUDGET, bootAssets, checkBudgets, cssAssets, formatSize, TOTAL_BUDGET } from './size-budget'

const directory = 'dist'

try {
  const indexPath = join(directory, 'index.html')
  if (!existsSync(indexPath)) throw new Error(`${indexPath} is missing (run pnpm build first)`)

  const index = readFileSync(indexPath)
  const bootFiles = new Set(['index.html', ...bootAssets(index.toString('utf8'))])
  let bootGzip = 0
  for (const file of bootFiles) {
    const content = file === 'index.html' ? index : readFileSync(join(directory, file))
    bootGzip += gzipSync(content, { level: 9 }).length
    if (file.toLowerCase().endsWith('.css')) {
      // Set iteration visits new dependencies and counts each file once.
      for (const asset of cssAssets(content.toString('utf8'), file)) bootFiles.add(asset)
    }
  }

  let total = 0
  for (const entry of readdirSync(directory, { recursive: true, withFileTypes: true })) {
    if (entry.isFile()) total += statSync(join(entry.parentPath, entry.name)).size
  }

  console.log(`boot slice (gzip): ${formatSize(bootGzip)} / ${formatSize(BOOT_GZIP_BUDGET)}`)
  for (const file of bootFiles) console.log(`  ${file}`)
  console.log(`total: ${formatSize(total)} / ${formatSize(TOTAL_BUDGET)}`)

  for (const error of checkBudgets({ bootGzip, total })) {
    console.error(`FAIL ${error}`)
    process.exitCode = 1
  }
} catch (error) {
  console.error(`FAIL ${error instanceof Error ? error.message : String(error)}`)
  process.exitCode = 1
}
