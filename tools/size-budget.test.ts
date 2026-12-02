import { spawnSync } from 'node:child_process'
import { createCipheriv, randomBytes } from 'node:crypto'
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { expect, it, vi } from 'vitest'
import { bootAssets, checkBudgets } from './size-budget'

const commandTimeout = 15_000
vi.setConfig({ testTimeout: commandTimeout + 5_000 })

const root = fileURLToPath(new URL('../', import.meta.url))

it('lists each local startup asset in Vite HTML once', () => {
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
    <link rel="canonical" href="./play">
    <link rel="prefetch" href="/future.js">
    <img loading="eager" src="/sprite.svg">
    <img loading="lazy" src="/later.svg">
  `

  expect(bootAssets(html).sort()).toEqual(['assets/game.css', 'assets/game.js', 'assets/shared.js', 'favicon.svg', 'sprite.svg'])
})

it.each([
  { name: 'at both limits', bootGzip: 1_000_000, total: 3_000_000, exceeded: false },
  { name: 'one byte over boot', bootGzip: 1_000_001, total: 3_000_000, exceeded: true },
  { name: 'one byte over total', bootGzip: 1_000_000, total: 3_000_001, exceeded: true },
])('decides whether the build is over budget $name', ({ bootGzip, total, exceeded }) => {
  expect(checkBudgets({ bootGzip, total }).length > 0).toBe(exceeded)
})

function runSize(project: string) {
  // pnpm test supplies the runner and the installed binaries on PATH.
  const pnpm = process.env.npm_execpath
  if (pnpm === undefined) throw new Error('Run the CLI tests with pnpm test')
  const [command, ...prefix] = /\.[cm]?js$/i.test(pnpm)
    ? [process.execPath, pnpm] as const
    : [pnpm] as const

  const profile = join(project, 'profile')
  mkdirSync(profile)
  return spawnSync(command, [...prefix, 'size'], {
    cwd: project,
    encoding: 'utf8',
    timeout: commandTimeout,
    env: {
      ...process.env,
      HOME: profile, USERPROFILE: profile, APPDATA: profile, LOCALAPPDATA: profile,
      XDG_CONFIG_HOME: profile, XDG_CACHE_HOME: profile, TMP: profile, TEMP: profile, TMPDIR: profile,
      npm_config_userconfig: join(profile, '.npmrc'),
      npm_config_globalconfig: join(profile, 'global.npmrc'),
    },
  })
}

function gzipBytes(file: string | Buffer): number {
  return gzipSync(file, { level: 9 }).length
}

function preloadAtGzipSize(target: number): Buffer {
  // Generate repeatable incompressible bytes, then trim them to account for gzip overhead.
  const data = createCipheriv('aes-128-ctr', Buffer.alloc(16), Buffer.alloc(16)).update(Buffer.alloc(target))
  let length = data.length
  for (let attempt = 0; attempt < 4; attempt++) {
    const file = data.subarray(0, length)
    const difference = target - gzipBytes(file)
    if (difference === 0) return file
    length += difference
  }
  throw new Error(`Could not make a preload of ${target} gzip bytes`)
}

function expectReportedSize(report: string, metric: 'boot' | 'total', bytes: number) {
  const label = new RegExp(`^\\s*${metric}\\b`, 'i')
  const line = report.split(/\r?\n/).find((entry) => label.test(entry))
  const [, amount, unit] = line?.match(/(\d+(?:\.\d+)?)\s*(B|kB|MB)\b/i) ?? []
  const units = new Map([['b', 1], ['kb', 1_000], ['mb', 1_000_000]])
  const scale = units.get(unit?.toLowerCase() ?? '')
  if (amount === undefined || scale === undefined) throw new Error(`Missing ${metric} size in report\n${report}`)

  const decimals = amount.split('.')[1]?.length ?? 0
  const rounding = scale / 10 ** decimals / 2
  expect(Math.abs(Number(amount) * scale - bytes), line).toBeLessThanOrEqual(rounding + 1e-6)
}

it.each([
  { name: 'a small build', overBoot: false, overTotal: false },
  { name: 'one byte over boot', overBoot: true, overTotal: false },
  { name: 'one byte over total', overBoot: false, overTotal: true },
  { name: 'one byte over both', overBoot: true, overTotal: true },
])('reports both sizes and enforces the limits for $name', ({ overBoot, overTotal }) => {
  const bootFiles = {
    'index.html': `
      <script type="module" src="/assets/game.js"></script>
      <link rel="stylesheet" href="/assets/game.css">
      <link rel="preload" as="fetch" href="/assets/preload.bin">
      <link rel="canonical" href="./play">
      <link rel="icon" href="/brand/robot logo.svg">
      <link rel="icon" href="/brand/robot%20logo.svg?v=2#mark">
      <img src="/art/eager.webp">
      <img src="/art/lazy.webp" loading="lazy">
    `,
    'assets/game.js': 'export const start = true\n',
    'assets/game.css': `.board { background-image: url('../art/board%20background.webp?skin#tile'), url(/brand/robot%20logo.svg) }\n`,
    'brand/robot logo.svg': '<svg xmlns="http://www.w3.org/2000/svg"/>',
    'art/board background.webp': Buffer.alloc(840, 17),
    'art/eager.webp': Buffer.alloc(750, 51),
  }
  const otherBoot = Object.values(bootFiles).reduce((sum, file) => sum + gzipBytes(file), 0)
  const preload = overBoot ? preloadAtGzipSize(1_000_001 - otherBoot) : randomBytes(4_000)
  const bootGzip = otherBoot + gzipBytes(preload)

  const files = { ...bootFiles, 'assets/preload.bin': preload, 'art/lazy.webp': Buffer.alloc(2_000, 13) }
  const otherTotal = Object.values(files).reduce((sum, file) => sum + Buffer.byteLength(file), 0)
  const replay = Buffer.alloc(overTotal ? 3_000_001 - otherTotal : 123)
  const total = otherTotal + replay.length

  const project = mkdtempSync(join(tmpdir(), 'rh-size-'))
  try {
    mkdirSync(join(project, 'tools'))
    for (const entry of ['package.json', 'tools/size-budget-cli.ts', 'tools/size-budget.ts']) {
      copyFileSync(join(root, entry), join(project, entry))
    }
    for (const [asset, contents] of Object.entries({ ...files, 'assets/replay/later.bin': replay })) {
      const file = join(project, 'dist', asset)
      mkdirSync(dirname(file), { recursive: true })
      writeFileSync(file, contents)
    }

    const { status, stdout, stderr, error } = runSize(project)
    expect(error).toBeUndefined()
    expect(status, stderr).toEqual(expect.any(Number))
    expect(status === 0, `${stdout}\n${stderr}`).toBe(!overBoot && !overTotal)
    expectReportedSize(stdout, 'boot', bootGzip)
    expectReportedSize(stdout, 'total', total)
  } finally {
    rmSync(project, { recursive: true, force: true })
  }
})
