import { expect, it } from 'vitest'
import tileConfig from '../../config/tiles.json'
import { skins } from '../save/skins'
import { robots, type RobotId } from '../sim/robots'
import { spriteUrl, type SpriteId } from './sprites'

const versions = Object.keys(robots) as RobotId[]
const robotAndHand: SpriteId[] = [
  ...skins.map(({ glyph }) => glyph),
  ...versions.map((robot) => `version-${robot}` as const),
  'hand',
]

it.each([
  ...Object.values(tileConfig).map(({ glyph }) => glyph).filter(Boolean),
  ...robotAndHand,
])('resolves %s to inline SVG', (id) => {
  expect(spriteUrl(id)).toMatch(/^data:image\/svg\+xml,%3Csvg\b/i)
})

it('treats floor as empty and rejects unknown sprite ids', () => {
  expect(spriteUrl(tileConfig.floor.glyph)).toBe('')
  expect(() => spriteUrl('missing')).toThrow('Unknown sprite: missing')
})

it('ships SVG artwork without text, scripts or external references', () => {
  const files = import.meta.glob<string>('./sprites/*.svg', { eager: true, query: '?raw', import: 'default' })
  for (const [file, svg] of Object.entries(files)) {
    expect(svg, file).toContain('viewBox="0 0 32 32"')
    expect(svg, file).not.toMatch(/<(?:text|script)\b|\bhref\s*=|\burl\s*\(/i)
  }
})
