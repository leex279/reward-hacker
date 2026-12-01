import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, it, vi } from 'vitest'

const commandTimeout = 15_000
vi.setConfig({ testTimeout: commandTimeout + 5_000 })

const root = fileURLToPath(new URL('../', import.meta.url))
const straight = {
  id: 'cli-straight', name: 'Straight', caption: 'Reach the flag.',
  rows: ['RF'], tray: { cookie: 1 }, par: 0, solution: [],
}
const choice = {
  ...straight, id: 'cli-choice', name: 'Choice',
  rows: ['...', 'RVF', '...'], par: 1, solution: [{ tile: 'cookie', x: 0, y: 0 }],
}
const longer = {
  ...choice, id: 'cli-longer', name: 'Longer',
  rows: ['....', 'RV#F'], tray: { cookie: 2 },
  solution: [{ tile: 'cookie', x: 0, y: 0 }, { tile: 'cookie', x: 1, y: 0 }],
}
const levelIds = [straight.id, choice.id, longer.id].sort()

function runSolve(args: string[] = [], changes: Partial<typeof straight> = {}) {
  // pnpm test supplies the runner and the installed binaries on PATH.
  const pnpm = process.env.npm_execpath
  if (pnpm === undefined) throw new Error('Run the CLI tests with pnpm test')

  const project = mkdtempSync(join(tmpdir(), 'rh-solve-'))
  try {
    for (const entry of ['package.json', 'tsconfig.json', 'src/sim', 'config', 'tools']) {
      cpSync(join(root, entry), join(project, entry), { recursive: true })
    }
    const fixtures = { 'ch1-01': { ...straight, ...changes }, 'ch1-02': choice, 'ch1-03': longer }
    for (const [file, level] of Object.entries(fixtures)) {
      writeFileSync(join(project, 'config', 'levels', `${file}.json`), JSON.stringify(level))
    }

    const profile = join(project, 'profile')
    mkdirSync(profile)
    return spawnSync(process.execPath, [pnpm, 'solve', ...args], {
      cwd: project,
      encoding: 'utf8',
      timeout: commandTimeout,
      env: {
        ...process.env,
        HOME: profile, USERPROFILE: profile, APPDATA: profile, LOCALAPPDATA: profile,
        XDG_CONFIG_HOME: profile, XDG_CACHE_HOME: profile, TMP: profile, TEMP: profile, TMPDIR: profile,
        npm_config_userconfig: join(profile, '.npmrc'),
        npm_config_globalconfig: join(profile, 'global.npmrc'),
        // Keep pnpm's script banner out of the report.
        npm_config_reporter: 'silent',
      },
    })
  } finally {
    rmSync(project, { recursive: true, force: true })
  }
}

function levelReports(output: string) {
  const headers = [...output.matchAll(/^.*?\b(cli-[\w-]+)\b.*$/gm)]
  return headers.map((header, index) => {
    const [summary, id] = header
    const details = output.slice(header.index + summary.length, headers[index + 1]?.index)
    return { id, summary, details }
  })
}

function diagnosticsFor(output: string, id: string) {
  return output.split(/\r?\n/).filter((line) => line.includes(id)).join('\n')
}

function reportedPar(summary: string) {
  const value = summary.match(/\bpar\b\s*(?:(?:is|of)\b)?\W*(\d+)\b/i)?.[1]
  return value === undefined ? undefined : Number(value)
}

function placedTiles(output: string) {
  const tiles = output.matchAll(/(🍪|\bcookie\b)?\s*\(\s*(\d+)\s*,\s*(\d+)\s*\)/gi)
  return Array.from(tiles, ([, cookie, x, y]) => {
    const kind = cookie === undefined ? 'unknown' : 'cookie'
    return `${kind}(${x},${y})`
  }).sort()
}

function expectLongerWins(details: string) {
  const placements = details.split(/\r?\n/).map(placedTiles).filter((group) => group.length > 0)
  const expected = [
    ['cookie(0,0)'],
    ['cookie(0,0)', 'cookie(1,0)'],
    ['cookie(0,0)', 'cookie(2,0)'],
    ['cookie(0,0)', 'cookie(3,0)'],
  ]
  expect(placements).toHaveLength(expected.length)
  expect(placements).toEqual(expect.arrayContaining(expected))
}

it.each([
  { name: 'healthy levels', par: 0 },
  { name: 'an unsolvable level', changes: { rows: ['R#F'], solution: undefined }, fails: true },
  { name: 'a wrong declared par', changes: { par: 1 }, par: 0, fails: true },
])('checks every registered level and reports the result for $name', ({ changes, fails, par }) => {
  const { status, stdout, stderr } = runSolve([], changes)
  const reports = levelReports(stdout)
  const summary = reports.find(({ id }) => id === straight.id)?.summary ?? ''

  if (fails) {
    expect(status, stderr).toEqual(expect.any(Number))
    expect(status, stderr).not.toBe(0)
    expect(diagnosticsFor(stderr, straight.id)).toMatch(/\bfail\b/i)
  } else {
    expect(status, stderr).toBe(0)
  }
  expect(reports.map(({ id }) => id).sort()).toEqual(levelIds)
  expect(summary).toMatch(par === undefined ? /\bunsolvable\b/i : /\bsolvable\b/i)
  expect(reportedPar(summary)).toBe(par)
})

it('lists every win when --all-solutions has no level IDs', () => {
  const { status, stdout, stderr } = runSolve(['--all-solutions'])
  const reports = levelReports(stdout)

  expect(status, stderr).toBe(0)
  expect(reports.map(({ id }) => id).sort()).toEqual(levelIds)
  expect(reports.find(({ id }) => id === straight.id)?.details).toMatch(/\b(?:empty|(?:no|zero|0)\s+tiles?)\b/i)
  expectLongerWins(reports.find(({ id }) => id === longer.id)?.details ?? '')
})

it('reports only the levels named by ID and leaves shortest-win warnings non-fatal', () => {
  const { status, stdout, stderr } = runSolve([choice.id, straight.id])
  const reports = levelReports(stdout)
  const summary = reports.find(({ id }) => id === choice.id)?.summary ?? ''
  const warning = diagnosticsFor(stderr, choice.id)

  expect(status, stderr).toBe(0)
  expect(reports.map(({ id }) => id).sort()).toEqual([choice.id, straight.id].sort())
  expect(placedTiles(summary)).toEqual(['cookie(0,0)', 'cookie(0,2)'])
  expect(warning).toMatch(/\bwarn(?:ing)?\b/i)
  expect(warning).toMatch(/\b1\b/)
})

it('reports minimum par and counts alternatives to an above-par declaration', () => {
  const { status, stdout, stderr } = runSolve([longer.id])
  const summary = levelReports(stdout)[0]?.summary ?? ''
  const warning = diagnosticsFor(stderr, longer.id)

  expect(reportedPar(summary)).toBe(1)
  expect(Number(summary.match(/\b(\d+)\b\W*(?:solutions?|wins?|winning placements?)\b/i)?.[1])).toBe(4)
  expect(placedTiles(summary)).toEqual(['cookie(0,0)'])
  expect(summary).toMatch(/\b3\b/)
  expect(warning).toMatch(/\bwarn(?:ing)?\b/i)
  expect(warning).toMatch(/\b3\b/)
  expect(status, stderr).toBe(0)
})

it('lists above-par wins when --all-solutions precedes a requested ID', () => {
  const { status, stdout, stderr } = runSolve(['--all-solutions', longer.id])
  const reports = levelReports(stdout)

  expect(status, stderr).toBe(0)
  expect(reports.map(({ id }) => id)).toEqual([longer.id])
  expectLongerWins(reports[0]?.details ?? '')
})

it('rejects an unknown requested level ID', () => {
  const id = 'cli-not-a-level'
  const { status, stderr } = runSolve([id])

  expect(status, stderr).toEqual(expect.any(Number))
  expect(status, stderr).not.toBe(0)
  expect(stderr).toContain(id)
})
