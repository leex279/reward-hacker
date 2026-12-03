type Region = { x: number; y: number; width: number; height: number }

export const boardEmoji = /\p{Extended_Pictographic}|\p{Emoji_Presentation}|[\u20e3\ufe0f]/u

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
