import { expect } from 'vitest'
import type { Locator } from 'vitest/browser'
import { loadSpriteImages, spriteUrl } from './sprites'

export type Region = { x: number; y: number; width: number; height: number }

export const boardEmoji = /\p{Extended_Pictographic}|\p{Emoji_Presentation}|[\u20e3\ufe0f]/u

/** Smallest changed-pixel count we accept for readable game art or text. */
export const readableFootprint = 64
const minimumContrastPerPixel = 16

/** Hide sprite backgrounds and images during the action, preserving layout and restoring styles. */
export async function withoutSprites<T>(root: Element, ids: readonly string[], action: () => Promise<T>): Promise<T> {
  const urls = new Set(ids.map(spriteUrl))
  const doc = root.ownerDocument
  const view = doc.defaultView!
  const sheet = doc.createElement('style')
  const rules: string[] = []
  const marked: Element[] = []
  try {
    for (const element of [root, ...root.querySelectorAll('*')]) {
      const selector = `[data-sprite-mask="${marked.length}"]`
      const start = rules.length
      if (element instanceof view.HTMLImageElement && urls.has(element.currentSrc || element.src)) {
        rules.push(`${selector} { visibility: hidden !important }`)
      }
      for (const pseudo of ['', '::before', '::after']) {
        const layers = view.getComputedStyle(element, pseudo || null).backgroundImage
        let masked = layers
        // Computed backgrounds resolve stylesheet rules, custom properties, and URL quoting.
        for (const url of urls) masked = masked.replaceAll(`url("${url}")`, 'none')
        if (masked !== layers) rules.push(`${selector}${pseudo} { background-image: ${masked} !important }`)
      }
      if (rules.length > start) {
        element.setAttribute('data-sprite-mask', String(marked.length))
        marked.push(element)
      }
    }
    sheet.textContent = `@layer { ${rules.join('\n')} }`
    doc.head.prepend(sheet)
    return await action()
  } finally {
    sheet.remove()
    for (const element of marked) element.removeAttribute('data-sprite-mask')
  }
}

export async function renderSpriteReference(id: string) {
  const images = await loadSpriteImages([id])
  const size = 128
  const canvas = new OffscreenCanvas(size, size)
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(images.get(id)!, 0, 0, size, size)
  const { bounds } = paintDifference(ctx.getImageData(0, 0, size, size), new ImageData(size, size))
  return { canvas, bounds }
}

type SpriteReference = Awaited<ReturnType<typeof renderSpriteReference>>

export function alignSpriteReference(reference: SpriteReference, background: ImageData, target: Region): ImageData {
  const ctx = new OffscreenCanvas(background.width, background.height).getContext('2d')!
  ctx.putImageData(background, 0, 0)
  ctx.imageSmoothingQuality = 'high'
  const { x, y, width, height } = reference.bounds
  const scale = Math.min(target.width / width, target.height / height)
  const fittedWidth = width * scale
  const fittedHeight = height * scale
  // Keep the entire reference in view and preserve its aspect ratio.
  ctx.drawImage(
    reference.canvas, x, y, width, height,
    target.x + (target.width - fittedWidth) / 2, target.y + (target.height - fittedHeight) / 2,
    fittedWidth, fittedHeight,
  )
  return ctx.getImageData(0, 0, background.width, background.height)
}

/** Measure the footprint and total channel change on two renders. */
export function paintDifference(
  before: ImageData,
  after: ImageData,
  region: Region = { x: 0, y: 0, width: before.width, height: before.height },
) {
  if (before.width !== after.width || before.height !== after.height) throw new Error('Image dimensions changed')
  const original = before.data
  const variant = after.data
  let pixels = 0
  let visiblePixels = 0
  let contrast = 0
  let left = before.width, top = before.height, right = 0, bottom = 0
  const firstX = Math.max(0, Math.floor(region.x))
  const firstY = Math.max(0, Math.floor(region.y))
  const endX = Math.min(before.width, Math.ceil(region.x + region.width))
  const endY = Math.min(before.height, Math.ceil(region.y + region.height))
  for (let y = firstY; y < endY; y += 1) {
    for (let x = firstX; x < endX; x += 1) {
      const offset = (y * before.width + x) * 4
      const change = Math.abs(original[offset]! - variant[offset]!)
        + Math.abs(original[offset + 1]! - variant[offset + 1]!)
        + Math.abs(original[offset + 2]! - variant[offset + 2]!)
        + Math.abs(original[offset + 3]! - variant[offset + 3]!)
      pixels += Number(change > 0)
      contrast += change
      // Keep tiny rendering differences outside the glyph from moving its fitted bounds.
      if (change < minimumContrastPerPixel) continue
      visiblePixels += 1
      left = Math.min(left, x)
      top = Math.min(top, y)
      right = Math.max(right, x + 1)
      bottom = Math.max(bottom, y + 1)
    }
  }
  const bounds = { x: left, y: top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) }
  return { pixels, visiblePixels, contrast, bounds }
}

type PaintDifference = ReturnType<typeof paintDifference>
const minimumVisible = 0.75

export function expectVisibleSprite(name: string, visible: PaintDifference, isolated: PaintDifference): void {
  // Require most of the isolated art, with room for antialiasing and the surface beneath it.
  const minimumPixels = Math.max(readableFootprint, isolated.pixels * minimumVisible)
  // A faint asset also makes the reference faint. Require an average RGB change of at least 16 per painted pixel.
  const minimumContrast = Math.max(visible.pixels * minimumContrastPerPixel, isolated.contrast * minimumVisible)
  expect(visible.pixels, `${name} footprint`).toBeGreaterThanOrEqual(minimumPixels)
  expect(visible.contrast, `${name} contrast`).toBeGreaterThanOrEqual(minimumContrast)
}

export function expectSpriteShape(name: string, painted: ImageData, background: ImageData, reference: SpriteReference) {
  const visible = paintDifference(painted, background)
  const aligned = alignSpriteReference(reference, background, visible.bounds)
  const expected = paintDifference(aligned, background)
  expectVisibleSprite(name, visible, expected)
  const mismatch = paintDifference(painted, aligned).contrast
  // Compare the shape with a margin for subpixel alignment and rasterization.
  expect(mismatch, `${name} shape`).toBeLessThanOrEqual((visible.contrast + expected.contrast) * 0.35)
  return { visible, mismatch }
}

export function svgText(source: string): string {
  const svg = new DOMParser().parseFromString(source, 'image/svg+xml')
  return Array.from(svg.querySelectorAll('text'), (label) => label.textContent).join(' ')
}

export async function renderedBoardText(doc = document): Promise<string> {
  const view = doc.defaultView!
  const elements = doc.querySelectorAll('#playfield, #playfield *, #tray, #tray *, #ghost-hand')
  const text: (string | null)[] = []
  const images = new Set<string>()
  for (const element of elements) {
    text.push(element.textContent)
    for (const pseudo of [null, '::before', '::after']) {
      const { content, backgroundImage } = view.getComputedStyle(element, pseudo)
      text.push(content)
      for (const [, url] of backgroundImage.matchAll(/url\("([^"]*)"\)/g)) images.add(url!)
    }
  }

  const labels = await Promise.all(Array.from(images, async (url) => {
    if (!/^data:image\/svg\+xml(?:;[^,]*)?,/i.test(url)) throw new Error(`Unscanned board image: ${url.slice(0, 60)}`)
    return svgText(await (await fetch(url)).text())
  }))
  return [...text, ...labels].join(' ')
}

export async function decodeScreenshot(png: string): Promise<ImageData> {
  const image = new Image()
  image.src = `data:image/png;base64,${png}`
  await image.decode()
  const { width, height } = image
  const ctx = new OffscreenCanvas(width, height).getContext('2d')!
  ctx.drawImage(image, 0, 0)
  return ctx.getImageData(0, 0, width, height)
}

const typography = (style: CSSStyleDeclaration) => [
  'font-family', 'font-size', 'font-style', 'font-weight', 'font-stretch', 'font-variant', 'font-kerning',
  'line-height', 'letter-spacing', 'word-spacing', 'text-transform', 'direction', 'vertical-align',
].map((property) => `${property}: ${style.getPropertyValue(property)}`).join('; ')

export const textScale = (painted: number, layout: number) => Math.abs(painted - layout) <= 0.5 ? 1 : painted / layout

export function mountTextReference(element: HTMLElement) {
  const view = element.ownerDocument.defaultView!
  const base = typography(view.getComputedStyle(element))
  const initial = typography(view.getComputedStyle(element, '::first-letter'))
  const { width, height } = element.getBoundingClientRect()

  // Use the capture document's top layer, even for a label inside an iframe.
  const surface = document.createElement('div')
  surface.popover = 'manual'
  surface.style.cssText = `
    all: initial !important;
    display: block !important;
    position: fixed !important;
    inset: 0 !important;
    padding: 4px !important;
    background: white !important;
  `
  const shadow = surface.attachShadow({ mode: 'open' })
  const line = document.createElement('p')
  line.textContent = element.textContent
  line.style.cssText = `${base}; color: black; -webkit-text-fill-color: black;
    margin: 0; width: max-content; white-space: nowrap; transform-origin: top left;
    scale: ${textScale(width, element.offsetWidth)} ${textScale(height, element.offsetHeight)}`
  const style = document.createElement('style')
  if (initial !== base) style.textContent = `p::first-letter { ${initial} }`
  shadow.append(style, line)
  document.body.append(surface)
  return surface
}

export function expectFullTextPaint(visible: PaintDifference, reference: ImageData, name: string) {
  const white = new ImageData(reference.width, reference.height)
  white.data.fill(255)
  const full = paintDifference(reference, white)
  const { bounds } = visible
  expect(bounds.width, `${name} paints text`).toBeGreaterThan(0)
  expect(bounds.width, `${name} paints the full line`).toBeGreaterThanOrEqual(full.bounds.width - 1)
  expect(bounds.height, `${name} paints the full height`).toBeGreaterThanOrEqual(full.bounds.height - 1)
  // The reference has a plain background. Compare the amount of paint separately from its color.
  expect(visible.pixels, `${name} is unclipped`).toBeGreaterThanOrEqual(full.pixels * 0.95)
}

function linearRgb(byte: number): number {
  const channel = byte / 255
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
}

function luminance(pixels: Uint8ClampedArray, offset: number): number {
  return 0.2126 * linearRgb(pixels[offset]!)
    + 0.7152 * linearRgb(pixels[offset + 1]!)
    + 0.0722 * linearRgb(pixels[offset + 2]!)
}

export async function expectPaintedText(target: Locator): Promise<void> {
  await expect.element(target).toBeVisible()
  const element = target.element() as HTMLElement
  const capture = async () => decodeScreenshot(await target.screenshot({ save: false, animations: 'disabled', scale: 'css' }))
  const painted = await capture()
  const style = element.getAttribute('style')
  element.style.setProperty('-webkit-text-fill-color', 'transparent', 'important')
  element.style.setProperty('text-shadow', 'none', 'important')
  try {
    const blank = await capture()
    const label = element.textContent?.trim()
    expect(paintDifference(painted, blank).pixels, `${label} painted footprint`).toBeGreaterThanOrEqual(readableFootprint)
    let contrasting = 0
    for (let offset = 0; offset < painted.data.length; offset += 4) {
      const foreground = luminance(painted.data, offset)
      const background = luminance(blank.data, offset)
      const ratio = (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05)
      contrasting += Number(ratio >= 4.5)
    }
    // Keep a core of contrasting pixels while allowing antialiased glyph edges.
    // https://www.w3.org/TR/WCAG22/#contrast-minimum
    expect(contrasting, `${label} pixels with 4.5:1 contrast`).toBeGreaterThanOrEqual(readableFootprint / 2)
  } finally {
    if (style === null) element.removeAttribute('style')
    else element.setAttribute('style', style)
  }
}

export function lightness(data: Uint8ClampedArray, offset: number): number {
  return (0.2126 * data[offset]! + 0.7152 * data[offset + 1]! + 0.0722 * data[offset + 2]!) / 255
}

export async function changedScreenshotPixels({ before, after, regions }: {
  before: string
  after: string
  regions?: readonly Region[]
}): Promise<number[]> {
  const [first, second] = await Promise.all([decodeScreenshot(before), decodeScreenshot(after)])
  const { width, height } = first
  if (width !== second.width || height !== second.height) throw new Error('Screenshot dimensions changed')
  const original = new Uint32Array(first.data.buffer)
  const variant = new Uint32Array(second.data.buffer)

  return (regions ?? [{ x: 0, y: 0, width, height }]).map((region) => {
    let changed = 0
    for (let y = region.y; y < region.y + region.height; y += 1) {
      for (let x = region.x; x < region.x + region.width; x += 1) {
        const index = y * width + x
        if (original[index] !== variant[index]) changed += 1
      }
    }
    return changed
  })
}
