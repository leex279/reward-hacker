import { expect, it, onTestFinished } from 'vitest'
import { skins } from '../save/skins'
import { robots, type RobotId } from '../sim/robots'
import { tiles } from '../sim/tiles'
import { boardEmoji, lightness, renderedBoardText, svgText } from './sprite.browser-fixture'
import { loadSpriteImages, robotSprites } from './sprites'

const size = 128
const surface = '#e2e8f0'

function neutralPaint(data: Uint8ClampedArray) {
  const pixels = new Uint32Array(data.buffer)
  const palette = new Map([[0, 0]])
  // Sample flat paint in the browser's raster. A larger raster leaves room inside thin strokes.
  return Array.from(pixels, (ink, index) => {
    const x = index % size
    if (x === 0 || x === size - 1 || pixels[index - 1] !== ink || pixels[index + 1] !== ink
      || pixels[index - size] !== ink || pixels[index + size] !== ink) return undefined
    const shade = palette.get(ink) ?? palette.size
    palette.set(ink, shade)
    return shade
  })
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

function paintGeometryDifference(
  first: ReturnType<typeof neutralPaint>, second: ReturnType<typeof neutralPaint>, masks?: readonly Uint8ClampedArray[],
) {
  let compared = 0
  let different = 0
  for (const [index, shade] of first.entries()) {
    const other = second[index]
    if (shade === undefined || other === undefined || masks?.every((mask) => mask[index * 4 + 3] === 0)) continue
    compared += 1
    different += Number(shade !== other)
  }
  return different / compared
}

it('distinguishes tiles, skins and version marks in greyscale', async () => {
  const tileIds = Object.values(tiles).map(({ glyph }) => glyph).filter(Boolean)
  const skinIds = skins.map(({ glyph }) => glyph)
  const versions = Object.keys(robots) as RobotId[]
  const marks = versions.map((robot) => robotSprites(skinIds[0]!, robot)[0])
  const images = await loadSpriteImages([...tileIds, ...skinIds, ...marks])
  const ctx = new OffscreenCanvas(size, size).getContext('2d')!
  const paint = new Map(Array.from(images, ([id, image]) => [id, raster(ctx, [image])]))
  const shapes = new Map(Array.from(paint, ([id, data]) => [id, neutralPaint(data)]))

  function compare(variants: readonly string[][], comparePlates = false) {
    const samples = variants.map((layers) => ({
      grey: raster(ctx, layers.map((id) => images.get(id)!), surface),
      shape: layers.map((id) => shapes.get(id)!).reduceRight((behind, front) =>
        front.map((shade, index) => shade === 0 ? behind[index] : shade),
      ),
      mask: comparePlates ? paint.get(layers[0]!)! : undefined,
    }))

    for (const [index, first] of samples.entries()) {
      for (let other = index + 1; other < samples.length; other += 1) {
        const second = samples[other]!
        const masks = comparePlates ? [first.mask!, second.mask!] : undefined
        const label = `${variants[index]!.join(' + ')} vs ${variants[other]!.join(' + ')}`
        expect(meanLightnessDifference(first.grey, second.grey, masks), label).toBeGreaterThan(0.06)
        expect(paintGeometryDifference(first.shape, second.shape, masks), `${label} with matching paint colours`).toBeGreaterThan(0.02)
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
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${body}</svg>`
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
    <rect width="4" height="4" fill="#101828" fill-opacity="0" stroke="#2364aa" stroke-opacity="0"/>
    ${artwork('#caf0f8', '#1d3557')}
  `)
  const ctx = new OffscreenCanvas(size, size).getContext('2d')!
  const first = neutralPaint(raster(ctx, [await svgImage(original)]))
  const second = neutralPaint(raster(ctx, [await svgImage(recoloured)]))
  expect(paintGeometryDifference(first, second), 'neutral artwork').toBe(0)
})

it('normalises <use> instances with inherited paint like equivalent inline artwork', async () => {
  const plate = 'x="6" y="5" width="20" height="22" rx="2" fill="#f3a681"'
  const bars = 'd="M12 11v9m8-9v9" fill="none"'
  const inline = svg(`
    <rect ${plate} stroke="#172554" stroke-width="2"/>
    <path ${bars} stroke="#3730a3" stroke-width="2" stroke-linecap="round"/>
    <path d="M16 11v9" stroke="#3730a3" stroke-width="2" stroke-linecap="round"/>
  `)
  const instance = svg(`
    <style>
      :root { stroke: #172554; stroke-width: 2; stroke-linecap: round }
      #bars { stroke: #3730a3 }
      g > path { stroke-width: 0 }
      use + path { stroke: #3730a3 }
    </style>
    <defs><rect id="plate" ${plate}/><path id="bars" ${bars}/></defs>
    <use href="#plate"/><use href="#bars"/>
    <path d="M16 11v9"/>
  `)
  const ctx = new OffscreenCanvas(size, size).getContext('2d')!
  const original = raster(ctx, [await svgImage(inline)])
  const copy = raster(ctx, [await svgImage(instance)])
  expect(meanLightnessDifference(original, copy), 'original artwork').toBe(0)
  expect(paintGeometryDifference(neutralPaint(original), neutralPaint(copy)), 'neutral artwork').toBe(0)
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
