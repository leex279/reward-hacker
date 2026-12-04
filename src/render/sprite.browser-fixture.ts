import { expect } from 'vitest'
import { loadSpriteImages, spriteUrl } from './sprites'

type Region = { x: number; y: number; width: number; height: number }

export const boardEmoji = /\p{Extended_Pictographic}|\p{Emoji_Presentation}|[\u20e3\ufe0f]/u

/** Smallest changed-pixel count we accept as a readable sprite footprint. */
export const readableFootprint = 64

const cssUrl = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^\s)]+))\s*\)/gi

/** Hide sprite backgrounds and images during the action, preserving layout and restoring styles. */
export async function withoutSprites<T>(root: Element, ids: readonly string[], action: () => Promise<T>): Promise<T> {
  const urls = new Set(ids.map(spriteUrl))
  const { CSSStyleDeclaration, HTMLImageElement } = root.ownerDocument.defaultView!
  const originals: [style: CSSStyleDeclaration, name: string, value: string, priority: string][] = []

  function maskStyle(style: CSSStyleDeclaration, name: string, replacement: string, priority?: string) {
    const originalPriority = style.getPropertyPriority(name)
    originals.push([style, name, style.getPropertyValue(name), originalPriority])
    style.setProperty(name, replacement, priority ?? originalPriority)
  }

  try {
    for (const element of [root, ...root.querySelectorAll('*')]) {
      if (!('style' in element) || !(element.style instanceof CSSStyleDeclaration)) continue
      const { style } = element
      if (element instanceof HTMLImageElement && urls.has(element.currentSrc || element.src)) {
        maskStyle(style, 'visibility', 'hidden', 'important')
      }
      for (const name of Array.from(style)) {
        const value = style.getPropertyValue(name)
        const masked = value.replace(cssUrl, (layer, double, single, bare) =>
          urls.has(double ?? single ?? bare) ? 'none' : layer,
        )
        if (masked !== value) maskStyle(style, name, masked)
      }
    }
    return await action()
  } finally {
    for (const [style, name, value, priority] of originals) style.setProperty(name, value, priority)
  }
}

export async function renderSpriteReference(id: string, size: number) {
  const images = await loadSpriteImages([id])
  const ctx = new OffscreenCanvas(size, size).getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, size, size)
  const empty = ctx.getImageData(0, 0, size, size)
  ctx.drawImage(images.get(id)!, 0, 0, size, size)
  return { painted: ctx.getImageData(0, 0, size, size), empty }
}

/** Measure the area and total RGB change on two opaque renders. */
export function paintDifference(before: ImageData, after: ImageData) {
  if (before.width !== after.width || before.height !== after.height) throw new Error('Image dimensions changed')
  const original = before.data
  const variant = after.data
  let pixels = 0
  let contrast = 0
  for (let offset = 0; offset < original.length; offset += 4) {
    const change = Math.abs(original[offset]! - variant[offset]!)
      + Math.abs(original[offset + 1]! - variant[offset + 1]!)
      + Math.abs(original[offset + 2]! - variant[offset + 2]!)
    if (change > 0) pixels += 1
    contrast += change
  }
  return { pixels, contrast }
}

type PaintDifference = ReturnType<typeof paintDifference>

export function expectVisibleSprite(name: string, visible: PaintDifference, isolated: PaintDifference): void {
  // Require most of the isolated art, with room for antialiasing and the surface beneath it.
  const minimumVisible = 0.75
  const minimumPixels = Math.max(readableFootprint, isolated.pixels * minimumVisible)
  // A faint asset also makes the reference faint. Require an average RGB change of at least 16 per painted pixel.
  const minimumContrast = Math.max(visible.pixels * 16, isolated.contrast * minimumVisible)
  expect(visible.pixels, `${name} footprint`).toBeGreaterThanOrEqual(minimumPixels)
  expect(visible.contrast, `${name} contrast`).toBeGreaterThanOrEqual(minimumContrast)
}

export function renderedBoardText(doc = document): string {
  const view = doc.defaultView!
  const elements = doc.querySelectorAll('#playfield, #playfield *, #tray, #tray *, #ghost-hand')
  return Array.from(elements).flatMap((element) => [
    element.textContent, view.getComputedStyle(element, '::before').content, view.getComputedStyle(element, '::after').content,
  ]).join(' ')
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
