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

function reportedLevels(output: string) {
  return Array.from(output.matchAll(/^(cli-\S+)\s/gm), ([, id]) => id)
}

it.each([
  { name: 'healthy levels', changes: {}, code: 0 },
  { name: 'an unsolvable level', changes: { rows: ['R#F'], solution: undefined }, code: 1 },
  { name: 'a wrong declared par', changes: { par: 1 }, code: 1 },
])('checks every registered level and returns the status for $name', ({ changes, code }) => {
  const { status, stdout, stderr } = runSolve([], changes)

  expect(status, stderr).toBe(code)
  expect(reportedLevels(stdout)).toEqual([straight.id, choice.id, longer.id])
})

it('reports only the levels named by ID and leaves shortest-win warnings non-fatal', () => {
  const { status, stdout, stderr } = runSolve([choice.id, straight.id])

  expect(status, stderr).toBe(0)
  expect(reportedLevels(stdout)).toEqual([choice.id, straight.id])
  expect(stderr).toMatch(/^\s*warn(?:ing)?\b/im)
})

it('warns about wins above par and lists their placements on request', () => {
  const compact = runSolve([longer.id])
  const expanded = runSolve([longer.id, '--all-solutions'])

  expect(compact.status, compact.stderr).toBe(0)
  expect(compact.stderr).toMatch(/^\s*warn(?:ing)?\b.*\b3\b/im)
  expect(compact.stdout.match(/\(\d+,\d+\)/g)).toEqual(['(0,0)'])
  expect(compact.stdout).toMatch(/\+3\b/)
  expect(expanded.status, expanded.stderr).toBe(0)
  const placements = expanded.stdout.split('\n').flatMap((line) => {
    const cells = line.match(/\(\d+,\d+\)/g)
    return cells === null ? [] : [cells]
  })
  expect(placements).toEqual([['(0,0)'], ['(0,0)', '(1,0)'], ['(0,0)', '(2,0)'], ['(0,0)', '(3,0)']])
})
