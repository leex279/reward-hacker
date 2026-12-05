import { expect } from 'vitest'
import type { Locator } from 'vitest/browser'
import { decodeScreenshot, paintDifference } from '../render/sprite.browser-fixture'

const referenceStyle = `
  :is(#result, #result *, :has(#result)) {
    overflow: visible !important;
    clip-path: none !important;
    contain: none !important;
  }
  :is(#outcome, #damage, #share) { white-space: nowrap !important }
`

function textBounds(element: Element) {
  const text = element.ownerDocument.createRange()
  text.selectNodeContents(element)
  return text.getBoundingClientRect()
}

export async function expectResultText(card: Locator, detail?: 'damage' | 'share') {
  const result = card.element()
  const doc = result.ownerDocument
  const view = doc.defaultView!
  const edges = result.getBoundingClientRect()
  const ids = detail ? ['outcome', detail] : ['outcome']
  const labels = ids.map((id) => {
    const element = result.querySelector(`#${id}`)!
    const name = `#${id} “${element.textContent}”`
    expect(element.checkVisibility({ opacityProperty: true, visibilityProperty: true }), name).toBe(true)
    // Screenshots crop to the card. Check the outer bounds before any scrolling for capture.
    const bounds = textBounds(element)
    expect(bounds.left, name).toBeGreaterThanOrEqual(Math.max(0, edges.left) - 0.5)
    expect(bounds.right, name).toBeLessThanOrEqual(Math.min(view.innerWidth, edges.right) + 0.5)
    expect(bounds.top, name).toBeGreaterThanOrEqual(edges.top - 0.5)
    expect(bounds.bottom, name).toBeLessThanOrEqual(edges.bottom + 0.5)
    return { id, name, element }
  })

  const capture = async () => decodeScreenshot(await card.screenshot({
    save: false, scale: 'css', animations: 'disabled',
  }))
  const style = doc.createElement('style')
  doc.head.append(style)
  async function measure(rules: string) {
    style.textContent = rules
    const shown = await capture()
    const cardBox = result.getBoundingClientRect()
    const ctx = new OffscreenCanvas(shown.width, shown.height).getContext('2d', { willReadFrequently: true })!
    const measurements = []
    for (const { id, element } of labels) {
      // Exclude the rest of the card from the pixel comparison.
      const box = textBounds(element)
      const x = Math.floor(box.left - cardBox.left) - 1
      const y = Math.floor(box.top - cardBox.top) - 1
      const width = Math.ceil(box.right - cardBox.left) + 1 - x
      const height = Math.ceil(box.bottom - cardBox.top) + 1 - y
      const crop = (image: ImageData) => {
        ctx.putImageData(image, 0, 0)
        return ctx.getImageData(x, y, width, height)
      }
      style.textContent = `${rules}\n#${id}, #${id}::first-letter {
        -webkit-text-fill-color: transparent !important;
        text-shadow: none !important;
      }`
      const paint = paintDifference(crop(shown), crop(await capture()))
      style.textContent = rules
      paint.bounds.x += x
      paint.bounds.y += y
      measurements.push(paint)
    }
    return measurements
  }

  try {
    const shown = await measure('')
    const reference = await measure(referenceStyle)
    for (const [index, { name }] of labels.entries()) {
      const visible = shown[index]!
      const full = reference[index]!
      const { bounds } = visible
      expect(bounds.width, `${name} paints text`).toBeGreaterThan(0)
      expect(bounds.height, `${name} occupies one line`).toBeLessThanOrEqual(full.bounds.height + 1)
      expect(bounds.width, `${name} paints the full line`).toBeGreaterThanOrEqual(full.bounds.width - 1)
      expect(bounds.height, `${name} paints the full height`).toBeGreaterThanOrEqual(full.bounds.height - 1)
      // Allow small changes in antialiasing between the clipped and unclipped paint layers.
      expect(visible.contrast, `${name} is unclipped`).toBeGreaterThanOrEqual(full.contrast * 0.95)
    }
    if (detail) {
      const a = shown[0]!.bounds
      const b = shown[1]!.bounds
      const xOverlap = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)
      const yOverlap = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)
      expect(Math.min(xOverlap, yOverlap), `#outcome and #${detail} overlap`).toBeLessThanOrEqual(1)
    }
  } finally {
    style.remove()
  }
}
