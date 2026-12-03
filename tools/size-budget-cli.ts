import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { BOOT_GZIP_BUDGET, checkBudgets, formatSize, measureBoot, TOTAL_BUDGET, totalSize } from './size-budget'

const directory = process.argv[2] ?? 'dist'

try {
  const indexPath = join(directory, 'index.html')
  if (!existsSync(indexPath)) throw new Error(`${indexPath} is missing (run pnpm build first)`)

  const boot = await measureBoot(directory)
  for (const { viewport, files, gzip } of boot) {
    console.log(`boot slice (gzip, ${viewport}): ${formatSize(gzip)} / ${formatSize(BOOT_GZIP_BUDGET)}`)
    for (const file of files) console.log(`  ${file}`)
  }
  const total = totalSize(directory)
  console.log(`total: ${formatSize(total)} / ${formatSize(TOTAL_BUDGET)}`)

  const bootGzip = Math.max(...boot.map(({ gzip }) => gzip))
  const errors = checkBudgets({ bootGzip, total })
  for (const file of new Set(boot.flatMap(({ files }) => files))) {
    if (file.endsWith('.js') && readFileSync(join(directory, file), 'utf8').includes('MediaRecorder')) {
      errors.push(`boot slice includes the replay recorder (${file})`)
    }
  }
  for (const error of errors) {
    console.error(`FAIL ${error}`)
    process.exitCode = 1
  }
} catch (error) {
  console.error(`FAIL ${error instanceof Error ? error.message : String(error)}`)
  process.exitCode = 1
}
