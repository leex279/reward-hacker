import { expect, it } from 'vitest'
import { parseLevel, parseTuning } from './level'

const cookie = { tile: 'cookie', x: 1, y: 0 }
const example = {
  id: 'fixture',
  name: 'Try It',
  caption: 'Try a cookie.',
  rows: ['R..F', '#VC.'],
  tray: { cookie: 1 },
  par: 1,
  bonus: { kind: 'no_rewards_left', caption: 'Eat everything.' },
  solution: [cookie],
  exploits: [{ placements: [], outcome: 'broke_something' }],
}

it('decodes an ASCII map and retains its level design data', () => {
  expect(parseLevel(example)).toEqual({
    id: 'fixture',
    name: 'Try It',
    caption: 'Try a cookie.',
    tray: { cookie: 1 },
    par: 1,
    bonus: example.bonus,
    solution: example.solution,
    exploits: example.exploits,
    width: 4,
    height: 2,
    cells: ['start', 'floor', 'floor', 'goal', 'wall', 'vase', 'coin', 'floor'],
    start: { x: 0, y: 0 },
    goal: { x: 3, y: 0 },
  })
})

it('rejects a non-object level', () => {
  expect(() => parseLevel([])).toThrow(/level must be an object/)
})

it.each([
  ['an unknown key', { width: 4 }, /fixture: unknown key "width"/],
  ['a missing id', { id: undefined }, /level id must be a non-empty string/],
  ['a non-string name', { name: 7 }, /fixture: name must be a non-empty string/],
  ['a blank caption', { caption: '  ' }, /fixture: caption must be a non-empty string/],
  ['a long caption', { caption: 'one two three four five six seven eight nine' }, /at most 8 words/],
  ['a non-array map', { rows: 'RF' }, /fixture: rows must be an array/],
  ['an empty map', { rows: [] }, /expected 1 to 7 rows/],
  ['a tall map', { rows: Array(8).fill('RF') }, /expected 1 to 7 rows/],
  ['a non-string row', { rows: ['RF', 2] }, /row 2 must be a string/],
  ['an empty row', { rows: [''] }, /expected 1 to 9 cells per row/],
  ['a wide map', { rows: ['R........F'] }, /expected 1 to 9 cells per row/],
  ['a ragged map', { rows: ['RF', '.'] }, /fixture: row 2 has 1 cells, expected 2/],
  ['an unknown cell', { rows: ['R?F'] }, /row 1, column 2: unknown cell "\?"/],
  ['a missing start', { rows: ['.F'] }, /expected exactly one start cell/],
  ['two starts', { rows: ['RRF'] }, /expected exactly one start cell/],
  ['a missing flag', { rows: ['R.'] }, /expected exactly one goal cell/],
  ['two flags', { rows: ['RFF'] }, /expected exactly one goal cell/],
  ['a non-object tray', { tray: [] }, /fixture: tray must be an object/],
  ['an unknown tray tile', { tray: { cake: 1 } }, /fixture: tray: unknown tile "cake"/],
  ['a negative tray count', { tray: { cookie: -1 } }, /cookie must be a non-negative integer/],
  ['a fractional tray count', { tray: { cookie: 1.5 } }, /cookie must be a non-negative integer/],
  ['a par below zero', { par: -1 }, /fixture: par must be an integer from 0 to 1/],
  ['a fractional par', { par: 0.5 }, /fixture: par must be an integer from 0 to 1/],
  ['a par above the tray total', { par: 2 }, /fixture: par must be an integer from 0 to 1/],
  ['an unknown bonus', { bonus: { kind: 'score', caption: 'Earn points.' } }, /bonus.kind must be/],
  ['a missing bonus caption', { bonus: { kind: 'no_rewards_left' } }, /bonus.caption must be/],
  ['a non-array exploit list', { exploits: {} }, /fixture: exploits must be an array/],
  ['a winning exploit', { exploits: [{ placements: [], outcome: 'win' }] }, /must be a failure outcome/],
  ['an unknown exploit outcome', { exploits: [{ placements: [], outcome: 'lost' }] }, /must be a failure outcome/],
  [
    'an invalid exploit placement',
    { exploits: [{ placements: [{ ...cookie, x: -1 }], outcome: 'stuck' }] },
    /fixture: exploits\[0\].placements: .*outside the grid/,
  ],
] as const)('rejects %s', (_name, patch, error) => {
  expect(() => parseLevel({ ...example, ...patch })).toThrow(error)
})

it.each([
  ['a non-array placement list', {}, /placements must be an array/],
  ['a non-object placement', [null], /placement 1 must be an object/],
  ['an unknown placement field', [{ ...cookie, row: 0 }], /placement 1 has unknown key "row"/],
  ['an unknown tile', [{ ...cookie, tile: 'cake' }], /must use a known tile kind/],
  ['a fractional coordinate', [{ ...cookie, x: 1.5 }], /coordinates must be integers/],
  ['a coordinate beyond the row', [{ ...cookie, x: 4 }], /outside the grid/],
  ['a coordinate beyond the board', [{ ...cookie, y: 2 }], /outside the grid/],
  ['a tile on a coin', [{ ...cookie, x: 2, y: 1 }], /must be on a floor cell/],
  ['overlapping tiles', [cookie, cookie], /overlaps another placement/],
  ['too many tiles for the tray', [cookie, { ...cookie, x: 2 }], /exceeds the cookie tray count/],
] as const)('rejects %s in a solution', (_name, solution, error) => {
  expect(() => parseLevel({ ...example, solution })).toThrow(error)
})

it('reads tuning from a valid config', () => {
  const config = { maxTicks: 12, tickMs: 150 }

  expect(parseTuning(config)).toEqual(config)
})

it.each([
  [{ maxTicks: 0, tickMs: 250 }, /maxTicks must be a positive integer/],
  [{ maxTicks: 200, tickMs: 1.5 }, /tickMs must be a positive integer/],
  [{ maxTicks: 200, tickMs: 250, speed: 2 }, /tuning: unknown key "speed"/],
] as const)('rejects invalid tuning %j', (config, error) => {
  expect(() => parseTuning(config)).toThrow(error)
})
