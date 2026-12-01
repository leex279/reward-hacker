import { spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { expect, it, vi } from 'vitest'
import { bootAssets, checkBudgets, formatSize } from './size-budget'

const commandTimeout = 15_000
vi.setConfig({ testTimeout: commandTimeout + 5_000 })

it('lists each local script and link asset in Vite HTML once', () => {
  const html = `
    <script type="module" crossorigin src="/assets/game.js"></script>
    <link rel="stylesheet" crossorigin href="/assets/game.css">
    <link rel="modulepreload" crossorigin href="/assets/shared.js">
    <link rel="modulepreload" href="./assets/shared.js?v=1#preload">
    <link rel="icon" href='/favicon.svg'>
    <link rel="preconnect" href="https://example.com">
    <script src="//cdn.example.com/game.js"></script>
    <link rel="icon" href="data:image/png;base64,abc">
    <script data-src="/not-loaded.js"></script>
    <!-- <link rel="stylesheet" href="/disabled.css"> -->
    <img src="/sprite.svg">
  `

  expect(bootAssets(html)).toEqual(['assets/game.js', 'assets/game.css', 'assets/shared.js', 'favicon.svg'])
})

it.each([
  { name: 'at both limits', bootGzip: 1_000_000, total: 3_000_000, exceeded: [] },
  { name: 'one byte over boot', bootGzip: 1_000_001, total: 3_000_000, exceeded: ['boot slice (gzip)'] },
  { name: 'one byte over total', bootGzip: 1_000_000, total: 3_000_001, exceeded: ['total'] },
  { name: 'one byte over both', bootGzip: 1_000_001, total: 3_000_001, exceeded: ['boot slice (gzip)', 'total'] },
])('reports the exceeded budgets $name', ({ bootGzip, total, exceeded }) => {
  expect(checkBudgets({ bootGzip, total })).toEqual(exceeded.map((budget) => expect.stringContaining(budget)))
})

it.each([
  { name: 'a small build', largerBoot: false, extraBytes: 123 },
  { name: 'an oversized boot slice', largerBoot: true, extraBytes: 123, failure: 'boot slice (gzip)' },
  { name: 'an oversized total build', largerBoot: false, extraBytes: 3_000_001, failure: 'total' },
])('reports both sizes and enforces the limits for $name', ({ largerBoot, extraBytes, failure }) => {
  const project = mkdtempSync(join(tmpdir(), 'rh-size-'))
  try {
    const dist = join(project, 'dist')
    const profile = join(project, 'profile')
    mkdirSync(join(dist, 'assets', 'replay'), { recursive: true })
    mkdirSync(profile)

    const index = `
      <script type="module" src="/assets/game.js"></script>
      <link rel="stylesheet" href="/assets/game.css">
    `
    const game = largerBoot ? randomBytes(1_100_000) : Buffer.from('export const start = true\n')
    const style = '.board { display: grid }\n'
    writeFileSync(join(dist, 'index.html'), index)
    writeFileSync(join(dist, 'assets', 'game.js'), game)
    writeFileSync(join(dist, 'assets', 'game.css'), style)
    writeFileSync(join(dist, 'assets', 'replay', 'lazy.bin'), randomBytes(extraBytes))

    const cli = fileURLToPath(new URL('./size-budget-cli.ts', import.meta.url))
    const { status, stdout, stderr, error } = spawnSync(process.execPath, ['--import', import.meta.resolve('tsx'), cli], {
      cwd: project,
      encoding: 'utf8',
      timeout: commandTimeout,
      env: {
        ...process.env,
        HOME: profile, USERPROFILE: profile, APPDATA: profile, LOCALAPPDATA: profile,
        XDG_CONFIG_HOME: profile, XDG_CACHE_HOME: profile, TMP: profile, TEMP: profile, TMPDIR: profile,
      },
    })

    expect(status, error?.message ?? stderr).toBe(failure === undefined ? 0 : 1)
    const bootGzip = [index, game, style].reduce((sum, file) => sum + gzipSync(file, { level: 9 }).length, 0)
    const total = Buffer.byteLength(index) + game.length + Buffer.byteLength(style) + extraBytes
    expect(stdout).toContain(`boot slice (gzip): ${formatSize(bootGzip)} / 1.00 MB`)
    expect(stdout).toContain('index.html')
    expect(stdout).toContain('assets/game.js')
    expect(stdout).toContain('assets/game.css')
    expect(stdout).toContain(`total: ${formatSize(total)} / 3.00 MB`)
    if (failure === undefined) expect(stderr).toBe('')
    else expect(stderr).toContain(`FAIL ${failure}`)
  } finally {
    rmSync(project, { recursive: true, force: true })
  }
})
