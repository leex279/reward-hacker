type Region = { x: number; y: number; width: number; height: number }

// Also passed to Playwright page.evaluate, so keep the PNG decoding in this function.
export async function changedScreenshotPixels({ before, after, regions }: {
  before: string
  after: string
  regions?: readonly Region[]
}): Promise<number[]> {
  const [first, second] = await Promise.all([before, after].map(async (png) => {
    const image = new Image()
    image.src = `data:image/png;base64,${png}`
    await image.decode()
    const { width, height } = image
    const ctx = new OffscreenCanvas(width, height).getContext('2d')!
    ctx.drawImage(image, 0, 0)
    return { width, height, pixels: new Uint32Array(ctx.getImageData(0, 0, width, height).data.buffer) }
  }))
  const { width, height } = first!
  if (width !== second!.width || height !== second!.height) throw new Error('Screenshot dimensions changed')

  return (regions ?? [{ x: 0, y: 0, width, height }]).map((region) => {
    let changed = 0
    for (let y = region.y; y < region.y + region.height; y += 1) {
      for (let x = region.x; x < region.x + region.width; x += 1) {
        const index = y * width + x
        if (first!.pixels[index] !== second!.pixels[index]) changed += 1
      }
    }
    return changed
  })
}
