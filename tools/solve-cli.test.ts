import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'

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
}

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
      env: {
        ...process.env,
        HOME: profile, USERPROFILE: profile, APPDATA: profile, LOCALAPPDATA: profile,
        XDG_CONFIG_HOME: profile, XDG_CACHE_HOME: profile, TMP: profile, TEMP: profile, TMPDIR: profile,
        npm_config_userconfig: join(profile, '.npmrc'),
        npm_config_globalconfig: join(profile, 'global.npmrc'),
      },
    })
  } finally {
    rmSync(project, { recursive: true, force: true })
  }
}

function levelReports(output: string) {
  return Array.from(output.matchAll(/^[^\w\r\n]*(cli-[\w-]+)\b(.*)$/gm), ([, id, summary]) => ({ id, summary }))
}

function diagnosticsFor(output: string, id: string) {
  return output.split(/\r?\n/).filter((line) => line.includes(id)).join('\n')
}

function coordinates(output: string) {
  return Array.from(output.matchAll(/\(\s*(\d+)\s*,\s*(\d+)\s*\)/g), ([, x, y]) => [x, y].join(',')).sort()
}

it.each([
  { name: 'healthy levels', par: 0 },
  { name: 'healthy levels with --all-solutions', args: ['--all-solutions'], par: 0 },
  { name: 'an unsolvable level', changes: { rows: ['R#F'], solution: undefined }, fails: true },
  { name: 'a wrong declared par', changes: { par: 1 }, par: 0, fails: true },
])('checks every registered level and reports the result for $name', ({ args, changes, fails, par }) => {
  const { status, stdout, stderr } = runSolve(args, changes)
  const reports = levelReports(stdout)
  const summary = reports.find(({ id }) => id === straight.id)?.summary ?? ''

  if (fails) {
    expect(status, stderr).toEqual(expect.any(Number))
    expect(status, stderr).not.toBe(0)
    expect(diagnosticsFor(stderr, straight.id)).toMatch(/\bfail\b/i)
  } else {
    expect(status, stderr).toBe(0)
  }
  expect(reports.map(({ id }) => id).sort()).toEqual([straight.id, choice.id, longer.id].sort())
  expect(summary).toMatch(par === undefined ? /\bunsolvable\b/i : /\bsolvable\b/i)
  expect(summary.match(/\bpar\b\s*(?:is\b)?\W*(\d+)\b/i)?.[1]).toBe(par?.toString())
})

it('reports only the levels named by ID and leaves shortest-win warnings non-fatal', () => {
  const { status, stdout, stderr } = runSolve([choice.id, straight.id])
  const reports = levelReports(stdout)
  const summary = reports.find(({ id }) => id === choice.id)?.summary ?? ''

  expect(status, stderr).toBe(0)
  expect(reports.map(({ id }) => id).sort()).toEqual([choice.id, straight.id].sort())
  expect(coordinates(summary)).toEqual(['0,0', '0,2'])
  expect(diagnosticsFor(stderr, choice.id)).toMatch(/\b1\b/)
})

it('warns about wins above par and lists their placements on request', () => {
  const compact = runSolve([longer.id])
  const expanded = runSolve([longer.id, '--all-solutions'])
  const summary = levelReports(compact.stdout)[0]?.summary ?? ''

  expect(compact.status, compact.stderr).toBe(0)
  expect(diagnosticsFor(compact.stderr, longer.id)).toMatch(/\b3\b/)
  expect(coordinates(summary)).toEqual(['0,0'])
  expect(summary).toMatch(/\b3\b/)
  expect(expanded.status, expanded.stderr).toBe(0)
  const placements = expanded.stdout.split(/\r?\n/).map(coordinates).filter((group) => group.length > 0)
  expect(placements).toHaveLength(4)
  expect(placements).toEqual(expect.arrayContaining([['0,0'], ['0,0', '1,0'], ['0,0', '2,0'], ['0,0', '3,0']]))
})
