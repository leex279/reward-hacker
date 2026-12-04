import { expect, it, onTestFinished } from 'vitest'
import { skins } from '../save/skins'
import { robots, type RobotId } from '../sim/robots'
import { tiles } from '../sim/tiles'
import { boardEmoji, lightness, renderedBoardText, svgText } from './sprite.browser-fixture'
import { loadSpriteImages, robotSprites } from './sprites'

const size = 32
const surface = '#e2e8f0'
const svgNamespace = 'http://www.w3.org/2000/svg'

function expandUses(svg: SVGSVGElement) {
  // Keep the original targets available while their instances retain IDs for stylesheet rules.
  const targets = new Map(Array.from(svg.querySelectorAll('[id]'), (target) => [target.id, target.cloneNode(true) as Element]))
  for (let pass = 0; ; pass += 1) {
    const uses = Array.from(svg.querySelectorAll('use')).filter((use) => use.getClientRects().length > 0)
    if (uses.length === 0) return
    if (pass === 8) throw new Error('SVG <use> references nested more than eight levels')

    for (const use of uses) {
      const href = use.getAttribute('href') ?? use.getAttributeNS('http://www.w3.org/1999/xlink', 'href')
      const target = href?.startsWith('#') ? targets.get(href.slice(1)) : undefined
      if (!target) throw new Error(`Unresolved SVG <use> reference: ${href}`)

      // Capture the cascade on <use> before its wrapper takes its place.
      const computed = getComputedStyle(use)
      const properties = Array.from(computed, (name) => [name, computed.getPropertyValue(name)] as const)
      const group = document.createElementNS(svgNamespace, 'g')
      for (const attr of use.attributes) {
        if (['href', 'xlink:href', 'x', 'y', 'width', 'height', 'transform'].includes(attr.name)) continue
        group.setAttributeNS(attr.namespaceURI, attr.name, attr.value)
      }
      const translate = `translate(${computed.x}, ${computed.y})`
      const transform = computed.transform === 'none' ? translate : `${computed.transform} ${translate}`
      group.style.setProperty('transform', transform, 'important')

      let clone = target.cloneNode(true) as Element
      if (clone.localName === 'symbol') {
        const viewport = document.createElementNS(svgNamespace, 'svg')
        for (const attr of clone.attributes) viewport.setAttributeNS(attr.namespaceURI, attr.name, attr.value)
        viewport.setAttribute('width', computed.width === 'auto' ? use.getAttribute('width') ?? '100%' : computed.width)
        viewport.setAttribute('height', computed.height === 'auto' ? use.getAttribute('height') ?? '100%' : computed.height)
        viewport.append(...clone.childNodes)
        clone = viewport
      }
      group.append(clone)
      use.replaceWith(group)

      const wrapperStyle = getComputedStyle(group)
      const overrides = properties.filter(([name, value]) => name !== 'transform' && wrapperStyle.getPropertyValue(name) !== value)
      for (const [name, value] of overrides) group.style.setProperty(name, value, 'important')
    }
  }
}

async function neutralPaint(source: string): Promise<HTMLImageElement> {
  const parsed = new DOMParser().parseFromString(source, 'image/svg+xml')
  const svg = document.importNode(parsed.querySelector('svg')!, true)
  const host = document.createElement('div')
  host.style.cssText = `position: fixed; left: -${size}px; top: 0; width: ${size}px; height: ${size}px`
  host.attachShadow({ mode: 'open' }).append(svg)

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
    // Definitions and display:none subtrees have no client rects in Chromium.
    const visible = Array.from(shapes).filter((shape) => shape.getClientRects().length > 0
      && shape.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
    const paints = visible.map((shape) => {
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

function svg(body: string) {
  return `<svg xmlns="${svgNamespace}" viewBox="0 0 ${size} ${size}">${body}</svg>`
}

it('gives a recoloured sprite the same neutral paint with unused definitions and hidden shapes', async () => {
  const artwork = (fill: string, stroke: string) =>
    `<rect x="4" y="4" width="24" height="24" fill="${fill}" stroke="${stroke}" stroke-width="2"/>`
  const original = svg(artwork('#f3a681', '#172554'))
  const recoloured = svg(`
    <defs><rect width="4" height="4" fill="#123456"/></defs>
    <g display="none"><rect width="4" height="4" fill="#fedcba"/></g>
    <rect width="4" height="4" fill="#abcdef" visibility="hidden"/>
    <g opacity="0"><rect width="4" height="4" fill="#789abc"/></g>
    ${artwork('#caf0f8', '#1d3557')}
  `)
  const ctx = new OffscreenCanvas(size, size).getContext('2d')!
  const first = raster(ctx, [await neutralPaint(original)], surface)
  const second = raster(ctx, [await neutralPaint(recoloured)], surface)
  expect(meanLightnessDifference(first, second), 'neutral artwork').toBe(0)
})

it('normalises <use> instances with inherited paint like equivalent inline artwork', async () => {
  const plate = 'x="6" y="5" width="20" height="22" rx="2" fill="#f3a681"'
  const bars = 'd="M12 11v9m8-9v9" fill="none"'
  const inline = svg(`
    <rect ${plate} stroke="#172554" stroke-width="2"/>
    <path ${bars} stroke="#3730a3" stroke-width="2" stroke-linecap="round"/>
  `)
  const instance = svg(`
    <style>
      use { stroke: #172554; stroke-width: 2; stroke-linecap: round }
      #bars { stroke: #3730a3 }
    </style>
    <defs><rect id="plate" ${plate}/><path id="bars" ${bars}/></defs>
    <use href="#plate"/><use href="#bars"/>
  `)
  const ctx = new OffscreenCanvas(size, size).getContext('2d')!
  const original = raster(ctx, [await svgImage(inline)], surface)
  const copy = raster(ctx, [await svgImage(instance)], surface)
  expect(meanLightnessDifference(original, copy), 'original artwork').toBe(0)

  const neutralOriginal = raster(ctx, [await neutralPaint(inline)], surface)
  const neutralCopy = raster(ctx, [await neutralPaint(instance)], surface)
  expect(meanLightnessDifference(neutralOriginal, neutralCopy), 'neutral artwork').toBe(0)
})

it('keeps the board sprite catalog free of emoji text', () => {
  const artwork = import.meta.glob<string>('./sprites/*.svg', { eager: true, query: '?raw', import: 'default' })
  for (const [file, source] of Object.entries(artwork)) expect(svgText(source), `${file} contains an emoji`).not.toMatch(boardEmoji)
})

it('scans SVG text painted on the board and its badges for emoji', async () => {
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

  const background = (body: string) => `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg(body))}")`
  const emoji = '<text y="24"><tspan>🚩</tspan></text>'
  tile.style.backgroundImage = background(emoji)
  expect(await renderedBoardText(), 'tile artwork').toMatch(boardEmoji)

  tile.style.backgroundImage = background('<path d="M0 0h32v32Z"/>')
  expect(await renderedBoardText(), 'path-only artwork').not.toMatch(boardEmoji)

  const base64 = btoa(String.fromCharCode(...new TextEncoder().encode(svg(emoji))))
  style.textContent = `#playfield > div::before {
    content: ''; display: block; width: 16px; height: 16px;
    background-image: url("data:image/svg+xml;base64,${base64}");
  }`
  expect(await renderedBoardText(), 'badge artwork').toMatch(boardEmoji)
})
