import { expect, it, onTestFinished } from 'vitest'
import { skins } from '../save/skins'
import { robots, type RobotId } from '../sim/robots'
import { tiles } from '../sim/tiles'
import { boardEmoji, lightness, renderedBoardText } from './sprite.browser-fixture'
import { loadSpriteImages, robotSprites } from './sprites'
import classic from './sprites/robot-classic.svg?raw'
import maximizer from './sprites/version-maximizer.svg?raw'

const definitions = 'defs, symbol, clipPath, mask, pattern, marker'
const size = 32
const surface = '#e2e8f0'

function expandUses(svg: SVGSVGElement) {
  for (let pass = 0; ; pass += 1) {
    const uses = Array.from(svg.querySelectorAll('use')).filter((use) => use.closest(definitions) === null)
    if (uses.length === 0) return
    if (pass === 8) throw new Error('SVG <use> references nested more than eight levels')

    for (const use of uses) {
      const href = use.getAttribute('href') ?? use.getAttributeNS('http://www.w3.org/1999/xlink', 'href')
      const target = href?.startsWith('#') ? svg.getElementById(href.slice(1)) : null
      if (!target) throw new Error(`Unresolved SVG <use> reference: ${href}`)

      // Re-create the instance's inherited paint and transform on its wrapper.
      const group = document.createElementNS(svg.namespaceURI, 'g')
      for (const attr of use.attributes) {
        if (['href', 'xlink:href', 'x', 'y', 'width', 'height', 'transform'].includes(attr.name)) continue
        group.setAttributeNS(attr.namespaceURI, attr.name, attr.value)
      }
      const translate = `translate(${use.x.baseVal.value} ${use.y.baseVal.value})`
      group.setAttribute('transform', `${use.getAttribute('transform') ?? ''} ${translate}`.trim())

      let clone = target.cloneNode(true) as Element
      if (clone.localName === 'symbol') {
        const viewport = document.createElementNS(svg.namespaceURI, 'svg')
        for (const attr of clone.attributes) viewport.setAttributeNS(attr.namespaceURI, attr.name, attr.value)
        viewport.setAttribute('width', use.getAttribute('width') ?? '100%')
        viewport.setAttribute('height', use.getAttribute('height') ?? '100%')
        viewport.append(...clone.childNodes)
        clone = viewport
      }
      clone.removeAttribute('id')
      for (const descendant of clone.querySelectorAll('[id]')) descendant.removeAttribute('id')
      group.append(clone)
      use.replaceWith(group)
    }
  }
}

async function neutralPaint(source: string): Promise<HTMLImageElement> {
  const parsed = new DOMParser().parseFromString(source, 'image/svg+xml')
  const svg = document.importNode(parsed.querySelector('svg')!, true)
  const host = document.createElement('div')
  host.hidden = true
  host.append(svg)

  // Keep the boundaries between different inks, including filled details.
  const shades = ['#fff', '#111', '#888', '#555', '#bbb']
  const palette = new Map<string, string>()
  function shade(paint: string) {
    if (paint === 'none') return paint
    const value = palette.get(paint) ?? shades[palette.size % shades.length]!
    palette.set(paint, value)
    return value
  }
  document.body.append(host)
  try {
    expandUses(svg)
    const shapes = svg.querySelectorAll<SVGElement>('path, rect, circle, ellipse, polygon, polyline, line')
    const paints = Array.from(shapes).filter((shape) => shape.closest(definitions) === null).map((shape) => {
      const { fill, stroke } = getComputedStyle(shape)
      return { shape, fill, stroke }
    })
    for (const { shape, fill, stroke } of paints) {
      shape.style.setProperty('fill', shade(fill), 'important')
      shape.style.setProperty('stroke', shade(stroke), 'important')
    }
  } finally {
    host.remove()
  }

  return svgImage(new XMLSerializer().serializeToString(svg))
}

async function svgImage(source: string): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(new Blob([source], { type: 'image/svg+xml' }))
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    return image
  } finally {
    URL.revokeObjectURL(url)
  }
}

function raster(ctx: OffscreenCanvasRenderingContext2D, layers: readonly HTMLImageElement[], background?: string) {
  ctx.clearRect(0, 0, size, size)
  if (background !== undefined) {
    ctx.fillStyle = background
    ctx.fillRect(0, 0, size, size)
  }
  for (const image of layers.slice().reverse()) ctx.drawImage(image, 0, 0, size, size)
  return ctx.getImageData(0, 0, size, size).data
}

function meanLightnessDifference(first: Uint8ClampedArray, second: Uint8ClampedArray, masks?: readonly Uint8ClampedArray[]) {
  let pixels = 0
  let difference = 0
  for (let offset = 0; offset < first.length; offset += 4) {
    // Use the union of the two marks' painted pixels wherever their plates sit.
    if (masks?.every((mask) => mask[offset + 3] === 0)) continue
    pixels += 1
    difference += Math.abs(lightness(first, offset) - lightness(second, offset))
  }
  return difference / pixels
}

it('distinguishes tiles, skins and version marks in greyscale', async () => {
  const tileIds = Object.values(tiles).map(({ glyph }) => glyph).filter(Boolean)
  const skinIds = skins.map(({ glyph }) => glyph)
  const versions = Object.keys(robots) as RobotId[]
  const marks = versions.map((robot) => robotSprites(skinIds[0]!, robot)[0])
  const images = await loadSpriteImages([...tileIds, ...skinIds, ...marks])
  const shapeImages = new Map(await Promise.all(
    Array.from(images, async ([id, image]) => {
      const source = await (await fetch(image.src)).text()
      return [id, await neutralPaint(source)] as const
    }),
  ))
  const ctx = new OffscreenCanvas(size, size).getContext('2d')!
  const plateMasks = new Map<string, Uint8ClampedArray>(marks.map((mark) => [mark, raster(ctx, [images.get(mark)!])]))

  function compare(variants: readonly string[][], comparePlates = false) {
    const samples = variants.map((layers) => ({
      grey: raster(ctx, layers.map((id) => images.get(id)!), surface),
      shape: raster(ctx, layers.map((id) => shapeImages.get(id)!), surface),
      mask: comparePlates ? plateMasks.get(layers[0]!)! : undefined,
    }))

    for (const [index, first] of samples.entries()) {
      for (let other = index + 1; other < samples.length; other += 1) {
        const second = samples[other]!
        const masks = comparePlates ? [first.mask!, second.mask!] : undefined
        const label = `${variants[index]!.join(' + ')} vs ${variants[other]!.join(' + ')}`
        expect(meanLightnessDifference(first.grey, second.grey, masks), label).toBeGreaterThan(0.06)
        expect(meanLightnessDifference(first.shape, second.shape, masks), `${label} with matching paint colours`).toBeGreaterThan(0.02)
      }
    }
  }

  compare(tileIds.map((id) => [id]))
  compare(skinIds.map((id) => [id]))
  compare(marks.map((id) => [id]), true)
  for (const robot of versions) compare(skinIds.map((skin) => robotSprites(skin, robot)))
  for (const skin of skinIds) compare(versions.map((robot) => robotSprites(skin, robot)), true)
})

it('gives a recoloured Classic the same neutral paint with unused definitions', async () => {
  const recoloured = classic.replace(/#[\da-f]{6}/gi, (colour) => {
    const inverted = 0xffffff - Number.parseInt(colour.slice(1), 16)
    return `#${inverted.toString(16).padStart(6, '0')}`
  }).replace('>', '><defs><rect width="1" height="1" fill="#123456"/></defs>')
  const ctx = new OffscreenCanvas(size, size).getContext('2d')!
  const original = raster(ctx, [await neutralPaint(classic)], surface)
  const copy = raster(ctx, [await neutralPaint(recoloured)], surface)
  expect(meanLightnessDifference(original, copy), 'neutral artwork').toBe(0)
})

it('normalises <use> instances with inherited paint like equivalent inline artwork', async () => {
  const instance = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
    <defs><path id="bars" d="M12 21v3m4-3v3m4-3v3"/></defs>
    <rect x="9" y="18" width="14" height="9" rx="2" fill="#fff" stroke="#172554" stroke-width="2" stroke-linecap="round"/>
    <use href="#bars" stroke="#172554" stroke-width="2" stroke-linecap="round"/>
  </svg>`
  const ctx = new OffscreenCanvas(size, size).getContext('2d')!
  const original = raster(ctx, [await svgImage(maximizer)], surface)
  const copy = raster(ctx, [await svgImage(instance)], surface)
  expect(meanLightnessDifference(original, copy), 'original artwork').toBe(0)

  const neutralOriginal = raster(ctx, [await neutralPaint(maximizer)], surface)
  const neutralCopy = raster(ctx, [await neutralPaint(instance)], surface)
  expect(meanLightnessDifference(neutralOriginal, neutralCopy), 'neutral artwork').toBe(0)
})

it('scans SVG text painted on the board and its badges for emoji', () => {
  const board = document.createElement('div')
  board.id = 'playfield'
  const tile = document.createElement('div')
  tile.style.cssText = 'width: 32px; height: 32px'
  board.append(tile)
  const style = document.createElement('style')
  document.body.append(board, style)
  onTestFinished(() => {
    board.remove()
    style.remove()
  })

  const background = (body: string) => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${body}</svg>`
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
  }
  const emoji = background('<text y="24"><tspan>🚩</tspan></text>')
  tile.style.backgroundImage = emoji
  expect(renderedBoardText(), 'tile artwork').toMatch(boardEmoji)

  tile.style.backgroundImage = background('<path d="M0 0h32v32Z"/>')
  expect(renderedBoardText(), 'path-only artwork').not.toMatch(boardEmoji)

  style.textContent = `#playfield > div::before {
    content: ''; display: block; width: 16px; height: 16px; background-image: ${emoji};
  }`
  expect(renderedBoardText(), 'badge artwork').toMatch(boardEmoji)
})
