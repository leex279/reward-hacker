import { expect } from 'vitest'
import { page, type Locator } from 'vitest/browser'
import { decodeScreenshot, expectFullTextPaint, mountTextReference, paintDifference, textScale } from '../render/sprite.browser-fixture'

const capture = async (target: Locator) => decodeScreenshot(await target.screenshot({
  save: false, scale: 'css', animations: 'disabled',
}))

function occupiedRows(text: Range, linePitch: number) {
  const rows: DOMRect[] = []
  for (const rect of text.getClientRects()) {
    if (rect.width === 0 || rect.height === 0) continue
    const center = rect.top + rect.height / 2
    // Merge fragments that share a row even when a styled glyph sits above its neighbors.
    if (!rows.some((row) => Math.abs(row.top + row.height / 2 - center) < Math.min(row.height, rect.height, linePitch) / 2)) {
      rows.push(rect)
    }
  }
  return rows.length
}

export async function expectResultText(card: Locator, detail?: 'damage' | 'explanation' | 'share') {
  const result = card.element()
  const doc = result.ownerDocument
  const view = doc.defaultView!
  const edges = result.getBoundingClientRect()
  const ids = detail ? ['outcome', detail] : ['outcome']
  const labels = ids.map((id) => {
    const element = result.querySelector<HTMLElement>(`#${id}`)!
    const name = `#${id} “${element.textContent}”`
    expect(element.checkVisibility({ opacityProperty: true, visibilityProperty: true }), name).toBe(true)
    const text = doc.createRange()
    text.selectNodeContents(element)
    const lineHeight = Number.parseFloat(view.getComputedStyle(element).lineHeight)
    const linePitch = (lineHeight || Infinity) * textScale(element.getBoundingClientRect().height, element.offsetHeight)
    expect(occupiedRows(text, linePitch), `${name} occupies one line`).toBe(1)
    // Screenshots crop to the card. Check the outer bounds before any scrolling for capture.
    const bounds = text.getBoundingClientRect()
    expect(bounds.left, name).toBeGreaterThanOrEqual(Math.max(0, edges.left) - 0.5)
    expect(bounds.right, name).toBeLessThanOrEqual(Math.min(view.innerWidth, edges.right) + 0.5)
    expect(bounds.top, name).toBeGreaterThanOrEqual(edges.top - 0.5)
    expect(bounds.bottom, name).toBeLessThanOrEqual(edges.bottom + 0.5)
    return { id, name, element, text }
  })

  const style = doc.createElement('style')
  doc.head.prepend(style)
  try {
    const shown = await capture(card)
    const cardBox = result.getBoundingClientRect()
    const ctx = new OffscreenCanvas(shown.width, shown.height).getContext('2d', { willReadFrequently: true })!
    const measurements = []
    for (const { id, text } of labels) {
      // Exclude the rest of the card from the pixel comparison.
      const box = text.getBoundingClientRect()
      const x = Math.floor(box.left - cardBox.left) - 1
      const y = Math.floor(box.top - cardBox.top) - 1
      const width = Math.ceil(box.right - cardBox.left) + 1 - x
      const height = Math.ceil(box.bottom - cardBox.top) + 1 - y
      const crop = (image: ImageData) => {
        ctx.putImageData(image, 0, 0)
        return ctx.getImageData(x, y, width, height)
      }
      style.textContent = `@layer {
        #${id}, #${id}::first-letter {
          -webkit-text-fill-color: transparent !important;
          text-shadow: none !important;
        }
      }`
      const visible = paintDifference(crop(shown), crop(await capture(card)))
      style.textContent = ''
      visible.bounds.x += x
      visible.bounds.y += y
      measurements.push(visible)
    }
    if (detail) {
      const a = measurements[0]!.bounds
      const b = measurements[1]!.bounds
      const xOverlap = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)
      const yOverlap = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)
      expect(Math.min(xOverlap, yOverlap), `#outcome and #${detail} overlap`).toBeLessThanOrEqual(1)
    }

    for (const [index, { element, name }] of labels.entries()) {
      const surface = mountTextReference(element)
      try {
        surface.showPopover()
        expectFullTextPaint(measurements[index]!, await capture(page.elementLocator(surface)), name)
      } finally {
        surface.remove()
      }
    }
  } finally {
    style.remove()
  }
}
