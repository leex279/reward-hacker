import { spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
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

function expectSizes(report: string, sizes: { phone: number; desktop: number; total: number }) {
  expectReportedSize(report, /^boot\b.*\bphone\b/i, sizes.phone)
  expectReportedSize(report, /^boot\b.*\bdesktop\b/i, sizes.desktop)
  expectReportedSize(report, /^total\b/i, sizes.total)
}

function gzipBytes(contents: Buffer) {
  return gzipSync(contents, { level: 9 }).length
}

function runSize(cwd: string, ...args: string[]) {
  // pnpm test supplies the runner on npm_execpath.
  const pnpm = process.env.npm_execpath
  if (pnpm === undefined) throw new Error('Run the CLI tests with pnpm test')
  const [command, ...prefix] = /\.[cm]?js$/i.test(pnpm)
    ? [process.execPath, pnpm] as const
    : [pnpm] as const
  const result = spawnSync(command, [...prefix, 'size', ...args], {
    cwd, encoding: 'utf8', timeout: 55_000,
  })
  expect(result.error).toBeUndefined()
  expect(result.status, result.stderr).toEqual(expect.any(Number))
  return result
}

const mountAtStartup = {
  phone: "if (matchMedia('(pointer: coarse)').matches) showSprite()",
  desktop: `
    if (matchMedia('(min-width: 1000px)').matches) {
      window.addEventListener('load', () => setTimeout(showSprite, 100), { once: true })
    }
  `,
  click: '',
}

it.each([
  { name: 'a touch-only opening image', mount: 'phone', extraBytes: 0 },
  { name: 'an opening image after load on desktop', mount: 'desktop', extraBytes: 0 },
  { name: 'the same image loaded on click', mount: 'click', extraBytes: 0 },
  { name: 'oversized unrequested files', mount: 'click', extraBytes: 3_100_000 },
  { name: 'an opening image and oversized unrequested files', mount: 'desktop', extraBytes: 3_100_000 },
] as const)('measures a Vite build with $name', async ({ mount, extraBytes }) => {
  const project = mkdtempSync(join(tmpdir(), 'rh-size-'))
  try {
    const dist = join(project, 'dist')
    writeFileSync(join(project, 'index.html'), `
      <!doctype html>
      <meta name="viewport" content="width=device-width, initial-scale=1">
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
      ${mountAtStartup[mount]}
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
    const boot = gzipBytes(html) + gzipBytes(js)
    const imageGzip = gzipBytes(png)

    const { status, stdout, stderr } = runSize(root, dist)
    expect(status === 0, `${stdout}\n${stderr}`).toBe(mount === 'click' && extraBytes === 0)
    if (mount !== 'click') expect(stderr).toMatch(/^FAIL\s+boot\b/im)
    if (extraBytes > 0) expect(stderr).toMatch(/^FAIL\s+total\b/im)
    expectSizes(stdout, {
      phone: boot + (mount === 'phone' ? imageGzip : 0),
      desktop: boot + (mount === 'desktop' ? imageGzip : 0),
      total: html.length + js.length + png.length + extraBytes,
    })
  } finally {
    rmSync(project, { recursive: true, force: true })
  }
})

it('measures the default dist and charges two spellings of one asset once', async () => {
  const project = mkdtempSync(join(tmpdir(), 'rh-size-'))
  try {
    const dist = join(project, 'dist')
    const publicDir = join(project, 'public')
    mkdirSync(publicDir)
    writeFileSync(join(publicDir, 'opening.svg'), randomBytes(600_000))
    writeFileSync(join(project, 'index.html'), `
      <!doctype html>
      <script>
        for (const path of ['/opening.svg', '/opening%2Esvg']) {
          void fetch(path).then(response => response.arrayBuffer())
        }
      </script>
    `)
    await build({ root: project, configFile: false, logLevel: 'silent', build: { outDir: dist } })
    copyFileSync(join(root, 'package.json'), join(project, 'package.json'))
    symlinkSync(join(root, 'tools'), join(project, 'tools'), 'junction')

    const html = readFileSync(join(dist, 'index.html'))
    const image = readFileSync(join(dist, 'opening.svg'))
    const boot = gzipBytes(html) + gzipBytes(image)
    const { status, stdout, stderr } = runSize(project)
    expect(status, `${stdout}\n${stderr}`).toBe(0)
    expectSizes(stdout, { phone: boot, desktop: boot, total: html.length + image.length })
  } finally {
    rmSync(project, { recursive: true, force: true })
  }
})
