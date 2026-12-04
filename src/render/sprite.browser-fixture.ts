import { spriteUrl } from './sprites'

type Region = { x: number; y: number; width: number; height: number }

export const boardEmoji = /\p{Extended_Pictographic}|\p{Emoji_Presentation}|[\u20e3\ufe0f]/u

/** Smallest changed-pixel count we accept as a readable sprite footprint. */
export const readableFootprint = 64

/** Mask inline sprite layers on the root and its descendants during the action, then restore them. */
export async function withoutSprites<T>(root: Element, ids: readonly string[], action: () => Promise<T>): Promise<T> {
  const urls = ids.map((id) => `url("${spriteUrl(id)}")`)
  const { HTMLElement } = root.ownerDocument.defaultView!
  const originals: [element: HTMLElement, name: string, value: string, priority: string][] = []

  try {
    for (const element of [root, ...root.querySelectorAll('*')]) {
      if (!(element instanceof HTMLElement)) continue
      for (const name of Array.from(element.style)) {
        const value = element.style.getPropertyValue(name)
        const masked = urls.reduce((layers, url) => layers.split(url).join('none'), value)
        if (masked === value) continue
        const priority = element.style.getPropertyPriority(name)
        originals.push([element, name, value, priority])
        element.style.setProperty(name, masked, priority)
      }
    }
    return await action()
  } finally {
    for (const [element, name, value, priority] of originals) element.style.setProperty(name, value, priority)
  }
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
