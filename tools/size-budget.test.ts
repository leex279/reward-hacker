import { spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { build } from 'vite'
import { expect, it, vi } from 'vitest'
import { checkBudgets, formatSize } from './size-budget'

vi.setConfig({ testTimeout: 60_000 })

const root = fileURLToPath(new URL('../', import.meta.url))
const sprite = randomBytes(1_100_000)

it.each([
  { name: 'at both limits', bootGzip: 1_000_000, total: 3_000_000, exceeded: false },
  { name: 'one byte over boot', bootGzip: 1_000_001, total: 3_000_000, exceeded: true },
  { name: 'one byte over total', bootGzip: 1_000_000, total: 3_000_001, exceeded: true },
])('decides whether the build is over budget $name', ({ bootGzip, total, exceeded }) => {
  expect(checkBudgets({ bootGzip, total }).length > 0).toBe(exceeded)
})

function expectReportedSize(report: string, label: RegExp, bytes: number) {
  const line = report.split(/\r?\n/).find((entry) => label.test(entry))
  const [, amount, unit] = line?.match(/(\d+(?:\.\d+)?)\s*(B|kB|MB)\b/i) ?? []
  const units = new Map([['b', 1], ['kb', 1_000], ['mb', 1_000_000]])
  const scale = units.get(unit?.toLowerCase() ?? '')
  if (amount === undefined || scale === undefined) throw new Error(`Missing ${label} size in report\n${report}`)

  const decimals = amount.split('.')[1]?.length ?? 0
  const rounding = scale / 10 ** decimals / 2
  expect(Math.abs(Number(amount) * scale - bytes), line).toBeLessThanOrEqual(rounding + 1e-6)
}

it('formats decimal kilobytes', () => {
  expectReportedSize(formatSize(5_600), /\bkB\b/i, 5_600)
})

function runSize(dist: string) {
  // pnpm test supplies the runner on npm_execpath.
  const pnpm = process.env.npm_execpath
  if (pnpm === undefined) throw new Error('Run the CLI tests with pnpm test')
  const [command, ...prefix] = /\.[cm]?js$/i.test(pnpm)
    ? [process.execPath, pnpm] as const
    : [pnpm] as const
  return spawnSync(command, [...prefix, 'size', dist], {
    cwd: root, encoding: 'utf8', timeout: 55_000,
  })
}

it.each([
  { name: 'an opening image on desktop', startOnDesktop: true, extraBytes: 0 },
  { name: 'the same image loaded on click', startOnDesktop: false, extraBytes: 0 },
  { name: 'oversized unrequested files', startOnDesktop: false, extraBytes: 3_100_000 },
  { name: 'an opening image and oversized unrequested files', startOnDesktop: true, extraBytes: 3_100_000 },
])('measures a Vite build with $name', async ({ startOnDesktop, extraBytes }) => {
  const project = mkdtempSync(join(tmpdir(), 'rh-size-'))
  try {
    const dist = join(project, 'dist')
    writeFileSync(join(project, 'index.html'), `
      <!doctype html>
      <button type="button">Show sprite</button>
      <script type="module" src="/main.ts"></script>
    `)
    writeFileSync(join(project, 'big.png'), sprite)
    writeFileSync(join(project, 'main.ts'), `
      import sprite from './big.png'
      function showSprite() {
        const image = document.createElement('img')
        image.src = sprite
        document.body.append(image)
      }
      document.querySelector('button').addEventListener('click', showSprite)
      ${startOnDesktop ? "if (matchMedia('(min-width: 1000px)').matches) showSprite()" : ''}
    `)
    if (extraBytes > 0) {
      const replay = join(project, 'public', 'replay')
      mkdirSync(replay, { recursive: true })
      writeFileSync(join(replay, 'later.bin'), Buffer.alloc(extraBytes))
    }
    await build({ root: project, configFile: false, logLevel: 'silent', build: { outDir: dist, assetsInlineLimit: 0 } })

    const assets = join(dist, 'assets')
    const emitted = readdirSync(assets)
    const script = emitted.find((file) => file.endsWith('.js'))
    const image = emitted.find((file) => file.endsWith('.png'))
    if (script === undefined || image === undefined) throw new Error('Expected the fixture script and sprite in dist/assets')
    const html = readFileSync(join(dist, 'index.html'))
    const js = readFileSync(join(assets, script))
    const png = readFileSync(join(assets, image))
    const boot = gzipSync(html, { level: 9 }).length + gzipSync(js, { level: 9 }).length
    const desktop = boot + (startOnDesktop ? gzipSync(png, { level: 9 }).length : 0)

    const { status, stdout, stderr, error } = runSize(dist)
    expect(error).toBeUndefined()
    expect(status, stderr).toEqual(expect.any(Number))
    expect(status === 0, `${stdout}\n${stderr}`).toBe(!startOnDesktop && extraBytes === 0)
    if (startOnDesktop) expect(stderr).toMatch(/^FAIL\s+boot\b/im)
    if (extraBytes > 0) expect(stderr).toMatch(/^FAIL\s+total\b/im)
    expectReportedSize(stdout, /^boot\b.*\bphone\b/i, boot)
    expectReportedSize(stdout, /^boot\b.*\bdesktop\b/i, desktop)
    expectReportedSize(stdout, /^total\b/i, html.length + js.length + png.length + extraBytes)
  } finally {
    rmSync(project, { recursive: true, force: true })
  }
})
