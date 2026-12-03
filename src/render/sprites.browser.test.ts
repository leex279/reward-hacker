import { expect, it } from 'vitest'
import { skins } from '../save/skins'
import { robots, type RobotId } from '../sim/robots'
import { tiles } from '../sim/tiles'
import { loadSpriteImages, robotSprites } from './sprites'

it('distinguishes tiles, skins and version marks in greyscale', async () => {
  const size = 32
  const full = { x: 0, y: 0, width: size, height: size }
  // Measure the pips over their plate, where the version differences are drawn.
  const plate = { x: 8, y: 17, width: 16, height: 11 }
  const tileIds = Object.values(tiles).map(({ glyph }) => glyph).filter(Boolean)
  const skinIds = skins.map(({ glyph }) => glyph)
  const versions = Object.keys(robots) as RobotId[]
  const marks = versions.map((robot) => robotSprites(skinIds[0]!, robot)[0])
  const images = await loadSpriteImages([...tileIds, ...skinIds, ...marks])
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!

  function compare(variants: readonly string[][], area = full) {
    const luminance = variants.map((layers) => {
      ctx.fillStyle = '#e2e8f0'
      ctx.fillRect(0, 0, size, size)
      for (const id of layers.slice().reverse()) ctx.drawImage(images.get(id)!, 0, 0, size, size)
      const { data } = ctx.getImageData(area.x, area.y, area.width, area.height)
      return Array.from({ length: data.length / 4 }, (_, index) => {
        const offset = index * 4
        return (0.2126 * data[offset]! + 0.7152 * data[offset + 1]! + 0.0722 * data[offset + 2]!) / 255
      })
    })

    for (const [index, first] of luminance.entries()) {
      for (let other = index + 1; other < luminance.length; other += 1) {
        const second = luminance[other]!
        const difference = first.reduce((sum, pixel, offset) => sum + Math.abs(pixel - second[offset]!), 0)
        const label = `${variants[index]!.join(' + ')} vs ${variants[other]!.join(' + ')}`
        expect(difference / first.length, label).toBeGreaterThan(0.06)
      }
    }
  }

  compare(tileIds.map((id) => [id]))
  compare(skinIds.map((id) => [id]))
  compare(marks.map((id) => [id]), plate)
  for (const robot of versions) compare(skinIds.map((skin) => robotSprites(skin, robot)))
  for (const skin of skinIds) compare(versions.map((robot) => robotSprites(skin, robot)), plate)
})
