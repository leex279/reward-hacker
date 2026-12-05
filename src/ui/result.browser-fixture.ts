import { expect } from 'vitest'
import { page, type Locator } from 'vitest/browser'
import { decodeScreenshot, paintDifference } from '../render/sprite.browser-fixture'

const capture = async (target: Locator) => decodeScreenshot(await target.screenshot({
  save: false, scale: 'css', animations: 'disabled',
}))

const typography = (style: CSSStyleDeclaration) => [
  'font-family', 'font-size', 'font-style', 'font-weight', 'font-stretch', 'font-variant', 'font-kerning',
  'line-height', 'letter-spacing', 'word-spacing', 'text-transform', 'direction', 'color',
].map((property) => `${property}: ${style.getPropertyValue(property)}`).join('; ')

async function referencePaint(element: HTMLElement) {
  const view = element.ownerDocument.defaultView!
  const base = typography(view.getComputedStyle(element))
  const initial = typography(view.getComputedStyle(element, '::first-letter'))
  const { width, height } = element.getBoundingClientRect()
  const scale = (painted: number, layout: number) => Math.abs(painted - layout) <= 0.5 ? 1 : painted / layout

  // The top layer escapes page clips. The shadow tree takes typography from the label.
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
  line.style.cssText = `${base}; margin: 0; width: max-content; white-space: nowrap; transform-origin: top left;
    scale: ${scale(width, element.offsetWidth)} ${scale(height, element.offsetHeight)}`
  const style = document.createElement('style')
  if (initial !== base) style.textContent = `p::first-letter { ${initial} }`
  shadow.append(style, line)
  document.body.append(surface)
  try {
    surface.showPopover()
    const painted = await capture(page.elementLocator(surface))
    const white = new ImageData(painted.width, painted.height)
    white.data.fill(255)
    return paintDifference(painted, white)
  } finally {
    surface.remove()
  }
}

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
    const element = result.querySelector<HTMLElement>(`#${id}`)!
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

  const style = doc.createElement('style')
  doc.head.prepend(style)
  try {
    const shown = await capture(card)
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
      const visible = measurements[index]!
      const full = await referencePaint(element)
      const { bounds } = visible
      expect(bounds.width, `${name} paints text`).toBeGreaterThan(0)
      expect(bounds.height, `${name} occupies one line`).toBeLessThanOrEqual(full.bounds.height + 1)
      expect(bounds.width, `${name} paints the full line`).toBeGreaterThanOrEqual(full.bounds.width - 1)
      expect(bounds.height, `${name} paints the full height`).toBeGreaterThanOrEqual(full.bounds.height - 1)
      // The reference has a plain background. Compare the amount of paint separately from its color.
      expect(visible.pixels, `${name} is unclipped`).toBeGreaterThanOrEqual(full.pixels * 0.95)
    }
  } finally {
    style.remove()
  }
}
