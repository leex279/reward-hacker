import { expect, it } from 'vitest'
import { skins } from '../save/skins'
import { robots, type RobotId } from '../sim/robots'
import { tiles } from '../sim/tiles'
import { loadSpriteImages, robotSprites } from './sprites'

async function neutralPaint(image: HTMLImageElement): Promise<HTMLImageElement> {
  const source = await (await fetch(image.src)).text()
  const parsed = new DOMParser().parseFromString(source, 'image/svg+xml')
  const svg = document.importNode(parsed.documentElement, true)
  const host = document.createElement('div')
  host.hidden = true
  host.append(svg)
  document.body.append(host)
  const paints = Array.from(svg.querySelectorAll<SVGElement>('path, rect, circle, ellipse, polygon, polyline, line'), (shape) => {
    const { fill, stroke } = getComputedStyle(shape)
    return { shape, fill, stroke }
  })
  host.remove()

  // Keep the boundaries between different inks, including filled details.
  const shades = ['#fff', '#111', '#888', '#555', '#bbb']
  const palette = new Map<string, string>()
  function shade(paint: string) {
    if (paint === 'none') return paint
    const value = palette.get(paint) ?? shades[palette.size % shades.length]!
    palette.set(paint, value)
    return value
  }
  for (const { shape, fill, stroke } of paints) {
    shape.style.setProperty('fill', shade(fill), 'important')
    shape.style.setProperty('stroke', shade(stroke), 'important')
  }
  const sourceWithNeutralPaint = new XMLSerializer().serializeToString(svg)
  const url = URL.createObjectURL(new Blob([sourceWithNeutralPaint], { type: 'image/svg+xml' }))
  try {
    const neutral = new Image()
    neutral.src = url
    await neutral.decode()
    return neutral
  } finally {
    URL.revokeObjectURL(url)
  }
}

it('distinguishes tiles, skins and version marks in greyscale', async () => {
  const size = 32
  const tileIds = Object.values(tiles).map(({ glyph }) => glyph).filter(Boolean)
  const skinIds = skins.map(({ glyph }) => glyph)
  const versions = Object.keys(robots) as RobotId[]
  const marks = versions.map((robot) => robotSprites(skinIds[0]!, robot)[0])
  const images = await loadSpriteImages([...tileIds, ...skinIds, ...marks])
  const shapeImages = new Map(await Promise.all(
    Array.from(images, async ([id, image]) => [id, await neutralPaint(image)] as const),
  ))
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!

  function raster(layers: readonly string[], sprites: typeof images, background?: string) {
    ctx.clearRect(0, 0, size, size)
    if (background !== undefined) {
      ctx.fillStyle = background
      ctx.fillRect(0, 0, size, size)
    }
    for (const id of layers.slice().reverse()) ctx.drawImage(sprites.get(id)!, 0, 0, size, size)
    return ctx.getImageData(0, 0, size, size).data
  }

  const plateMasks = new Map<string, Uint8ClampedArray>(marks.map((mark) => [mark, raster([mark], images)]))
  const lightness = (data: Uint8ClampedArray, offset: number) =>
    (0.2126 * data[offset]! + 0.7152 * data[offset + 1]! + 0.0722 * data[offset + 2]!) / 255

  function compare(variants: readonly string[][], comparePlates = false) {
    const samples = variants.map((layers) => ({
      grey: raster(layers, images, '#e2e8f0'),
      shape: raster(layers, shapeImages, '#e2e8f0'),
      mask: comparePlates ? plateMasks.get(layers[0]!)! : undefined,
    }))

    for (const [index, first] of samples.entries()) {
      for (let other = index + 1; other < samples.length; other += 1) {
        const second = samples[other]!
        let pixels = 0
        let grey = 0
        let shape = 0
        for (let offset = 0; offset < first.grey.length; offset += 4) {
          // Use the union of the two marks' painted pixels wherever their plates sit.
          if (comparePlates && first.mask![offset + 3] === 0 && second.mask![offset + 3] === 0) continue
          pixels += 1
          grey += Math.abs(lightness(first.grey, offset) - lightness(second.grey, offset))
          shape += Math.abs(lightness(first.shape, offset) - lightness(second.shape, offset))
        }
        const label = `${variants[index]!.join(' + ')} vs ${variants[other]!.join(' + ')}`
        expect(grey / pixels, label).toBeGreaterThan(0.06)
        expect(shape / pixels, `${label} with matching paint colours`).toBeGreaterThan(0.02)
      }
    }
  }

  compare(tileIds.map((id) => [id]))
  compare(skinIds.map((id) => [id]))
  compare(marks.map((id) => [id]), true)
  for (const robot of versions) compare(skinIds.map((skin) => robotSprites(skin, robot)))
  for (const skin of skinIds) compare(versions.map((robot) => robotSprites(skin, robot)), true)
})
