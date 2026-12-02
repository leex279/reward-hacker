import { expect, it, onTestFinished } from 'vitest'
import markup from '../../index.html?raw'
import { OUTCOMES } from '../sim/model'
import { copy, damageLine } from './copy'
import './style.css'

const visibilityOptions = { opacityProperty: true, visibilityProperty: true }

function expectVisibleSingleLine(element: HTMLElement): DOMRect {
  expect(element.checkVisibility(visibilityOptions), element.id).toBe(true)
  const text = document.createRange()
  text.selectNodeContents(element)
  const lines = text.getClientRects()
  expect(lines.length, element.textContent).toBe(1)
  return lines[0]!
}

it('starts hidden and renders result copy on one line at 375 px', () => {
  expect(window.innerWidth).toBe(375)
  const app = new DOMParser().parseFromString(markup, 'text/html').getElementById('app')!
  app.querySelector<HTMLElement>('#game')!.hidden = false
  document.body.append(app)
  onTestFinished(() => app.remove())
  const result = app.querySelector<HTMLElement>('#result')!
  const heading = result.querySelector<HTMLElement>('#outcome')!
  const damage = result.querySelector<HTMLElement>('#damage')!
  const teaser = result.querySelector<HTMLElement>('#teaser')!

  expect(result.checkVisibility(visibilityOptions)).toBe(false)
  result.hidden = false
  for (const outcome of OUTCOMES) {
    heading.textContent = copy.outcomes[outcome]
    expectVisibleSingleLine(heading)
  }
  damage.hidden = false
  for (const count of [1, 2]) {
    damage.textContent = damageLine(count)
    const line = expectVisibleSingleLine(damage)
    const { left, right } = damage.getBoundingClientRect()
    expect(line.left).toBeGreaterThanOrEqual(left)
    expect(line.right).toBeLessThanOrEqual(right)
  }
  teaser.hidden = false
  teaser.textContent = copy.chapters.ch2.teaser!
  expectVisibleSingleLine(teaser)
})
