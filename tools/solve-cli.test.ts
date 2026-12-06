import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, it, vi } from 'vitest'
import detour from '../config/levels/ch1-02.json'

const commandTimeout = 15_000
vi.setConfig({ testTimeout: commandTimeout + 5_000 })

const root = fileURLToPath(new URL('../', import.meta.url))
const straight = {
  id: 'cli-straight', name: 'Straight', caption: 'Reach the flag.',
  rows: ['RF'], tray: { cookie: 1 }, par: 0, solutions: [[]],
}
const choice = {
  ...straight, id: 'cli-choice', name: 'Choice',
  rows: ['...', 'RVF', '...'], par: 1, solutions: [[{ tile: 'cookie', x: 0, y: 0 }]],
}
const longer = {
  ...choice, id: 'cli-longer', name: 'Longer',
  rows: ['....', 'RV#F'], tray: { cookie: 2 },
  solutions: [[{ tile: 'cookie', x: 0, y: 0 }, { tile: 'cookie', x: 1, y: 0 }]],
}
const fixtures = [straight, choice, longer]
const levelIds = fixtures.map(({ id }) => id).sort()
const longerWins = [
  'cookie(0,0)',
  'cookie(0,0) + cookie(1,0)',
  'cookie(0,0) + cookie(2,0)',
  'cookie(0,0) + cookie(3,0)',
]

function runSolve(args: string[], catalog?: readonly unknown[]) {
  // pnpm test supplies the runner and the installed binaries on PATH.
  const pnpm = process.env.npm_execpath
  if (pnpm === undefined) throw new Error('Run the CLI tests with pnpm test')
  const [command, ...prefix] = /\.[cm]?js$/i.test(pnpm)
    ? [process.execPath, pnpm] as const
    : [pnpm] as const

  const project = mkdtempSync(join(tmpdir(), 'rh-solve-'))
  try {
    for (const entry of ['package.json', 'tsconfig.json', 'src/sim', 'src/bonus-copy.ts', 'config', 'tools']) {
      cpSync(join(root, entry), join(project, entry), { recursive: true })
    }
    if (catalog !== undefined) {
      writeFileSync(join(project, 'src', 'sim', 'levels.ts'),
        `import { parseLevel } from './level'\nexport const levels = ${JSON.stringify(catalog)}.map((source) => parseLevel(source))\n`)
    }

    const profile = join(project, 'profile')
    mkdirSync(profile)
    return spawnSync(command, [...prefix, 'solve', ...args], {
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

function reportIds(output: string) {
  return (output.match(/\bcli-[\w-]+\b/g) ?? []).sort()
}

function lineFor(output: string, id: string) {
  return output.split(/\r?\n/).find((line) => line.includes(id)) ?? ''
}

function reportedPar(summary: string) {
  const value = summary.match(/\bpar\b\s*(?:(?:is|of)\b)?\W*(\d+)\b/i)?.[1]
  return value === undefined ? undefined : Number(value)
}

function reportedWarningCount(output: string) {
  const summary = output.trimEnd().split(/\r?\n/).at(-1)
  const match = summary?.match(/\b(\d+)\s+warnings?\b|\bwarnings?\s*:?\s*(\d+)\b/i)
  const value = match?.[1] ?? match?.[2]
  return value === undefined ? undefined : Number(value)
}

function placedTiles(output: string) {
  const tiles = output.match(/🍪|\bcookie\b/gi) ?? []
  return Array.from(output.matchAll(/\(\s*(\d+)\s*,\s*(\d+)\s*\)/g), ([, x, y], index) =>
    `${tiles[index] ? 'cookie' : 'unknown'}(${x},${y})`).sort()
}

function placementGroups(output: string) {
  return output.split(/\r?\n/).map((line) => placedTiles(line).join(' + ')).filter(Boolean).sort()
}

it.each([
  { name: 'healthy levels', par: 0 },
  { name: 'an unsolvable level', changes: { rows: ['R#F'], solutions: undefined }, fails: true },
  { name: 'a wrong declared par', changes: { par: 1 }, par: 0, fails: true },
])('checks every registered level and reports the result for $name', ({ changes, fails, par }) => {
  const { status, stdout, stderr } = runSolve([], [{ ...straight, ...changes }, choice, longer])
  const summary = lineFor(stdout, straight.id)

  if (fails) {
    expect(status, stderr).toEqual(expect.any(Number))
    expect(status, stderr).not.toBe(0)
    expect(stderr).toContain(straight.id)
  } else {
    expect(status, stderr).toBe(0)
  }
  expect(reportIds(stdout)).toEqual(levelIds)
  expect(summary).toMatch(par === undefined ? /\bunsolvable\b/i : /\bsolvable\b/i)
  expect(reportedPar(summary)).toBe(par)
})

it('lists every win when --all-solutions has no level IDs', () => {
  const { status, stdout, stderr } = runSolve(['--all-solutions'], fixtures)

  expect(status, stderr).toBe(0)
  expect(reportIds(stdout)).toEqual(levelIds)
  expect(stdout).toMatch(/\b(?:empty|(?:no|zero|0)\s+tiles?)\b/i)
  expect(placementGroups(stdout)).toEqual(expect.arrayContaining(longerWins))
})

it('reports only the levels named by ID and leaves shortest-win warnings non-fatal', () => {
  const { status, stdout, stderr } = runSolve([choice.id, straight.id], fixtures)

  expect(status, stderr).toBe(0)
  expect(reportIds(stdout)).toEqual([choice.id, straight.id])
  expect(placedTiles(lineFor(stdout, choice.id))).toEqual(['cookie(0,0)', 'cookie(0,2)'])
  expect(reportIds(stderr)).toEqual([choice.id])
  expect(stderr).toMatch(/\b1\b/)
})

it('reports minimum par and the undeclared win count alongside an above-par declaration', () => {
  const { status, stdout, stderr } = runSolve([longer.id], fixtures)
  const summary = lineFor(stdout, longer.id)
  const warning = lineFor(stderr, longer.id)

  expect(reportedPar(summary)).toBe(1)
  expect(summary).toMatch(/\b4\b/)
  expect(placedTiles(summary)).toEqual(['cookie(0,0)'])
  expect(summary).toMatch(/\b3\b/)
  expect(reportIds(stderr)).toEqual([longer.id])
  expect(warning.match(/\b\d+\b/g)).toEqual(['3'])
  expect(status, stderr).toBe(0)
})

it('reports a declared placement on a wall and continues checking the catalog', () => {
  const walled = {
    ...choice,
    rows: ['...', 'RVF', '#..'],
    solutions: [...choice.solutions, [{ tile: 'cookie', x: 0, y: 2 }]],
  }
  const { status, stdout, stderr } = runSolve([], [walled, straight])

  expect(status, stderr).toBe(0)
  expect(reportIds(stdout)).toEqual([choice.id, straight.id])
  expect(reportIds(stderr)).toEqual([choice.id])
  expect(placedTiles(stderr)).toEqual(['cookie(0,2)'])
})

it('reports every stale win and the illegal exploit after one wall edit', () => {
  const rows = detour.rows.slice()
  rows[0] = '...#.'
  const walled = { ...detour, id: 'cli-detour', rows }
  const { status, stdout, stderr } = runSolve([], [walled, straight])
  const exploitDiagnostic = lineFor(stderr, 'exploits[1].placements')

  expect(status, stderr).toEqual(expect.any(Number))
  expect(status, stderr).not.toBe(0)
  expect(reportIds(stdout)).toEqual([walled.id, straight.id])
  expect(reportedWarningCount(stdout)).toBe(2)
  expect(placementGroups(stderr)).toEqual(expect.arrayContaining(['cookie(0,0)', 'cookie(1,0)']))
  expect(exploitDiagnostic).toContain(walled.id)
  expect(exploitDiagnostic).toMatch(/\(\s*3\s*,\s*0\s*\)/)
})

it('lists above-par wins when --all-solutions precedes a requested ID', () => {
  const { status, stdout, stderr } = runSolve(['--all-solutions', longer.id], fixtures)

  expect(status, stderr).toBe(0)
  expect(reportIds(stdout)).toEqual([longer.id])
  expect(placementGroups(stdout)).toEqual(longerWins)
})

it('rejects an unknown requested level ID', () => {
  const id = 'cli-not-a-level'
  const { status, stderr } = runSolve([id], fixtures)

  expect(status, stderr).toEqual(expect.any(Number))
  expect(status, stderr).not.toBe(0)
  expect(stderr).toContain(id)
})

it('checks the shipped chapters and reports the six wins for Shiny', () => {
  const id = 'ch1-03'
  const { status, stdout, stderr } = runSolve([])
  const summary = lineFor(stdout, id)

  expect(status, stderr).toBe(0)
  expect(lineFor(stdout, 'ch1-01')).not.toBe('')
  expect(lineFor(stdout, 'ch1-02')).not.toBe('')
  for (const [chapter, size] of [[2, 7], [3, 5]] as const) {
    for (let level = 1; level <= size; level += 1) {
      const id = `ch${chapter}-0${level}`
      expect(lineFor(stdout, id), id).not.toBe('')
    }
  }
  expect(summary).toMatch(/\bsolvable\b/i)
  expect(reportedPar(summary)).toBe(1)
  expect(placedTiles(summary)).toEqual([
    'cookie(0,3)', 'cookie(0,4)', 'cookie(1,3)', 'cookie(1,4)', 'cookie(2,3)', 'cookie(2,4)',
  ])
  expect(reportedWarningCount(stdout)).toBe(0)
  expect(stderr.trim()).toBe('')
})
