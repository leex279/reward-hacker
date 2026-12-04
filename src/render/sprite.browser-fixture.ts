export type Region = { x: number; y: number; width: number; height: number }

export const boardEmoji = /\p{Extended_Pictographic}|\p{Emoji_Presentation}|[\u20e3\ufe0f]/u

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
