import { expect, it, onTestFinished } from 'vitest'
import markup from '../../index.html?raw'
import { OUTCOMES } from '../sim/model'
import { copy, damageLine } from './copy'
import './style.css'

const visibilityOptions = { opacityProperty: true, visibilityProperty: true }

function expectVisibleSingleLine(element: HTMLElement): void {
  expect(element.checkVisibility(visibilityOptions), element.id).toBe(true)
  const text = document.createRange()
  text.selectNodeContents(element)
  expect(text.getClientRects().length, element.textContent).toBe(1)
}

it('starts hidden and renders result copy on one line at 375 px', () => {
  expect(window.innerWidth).toBe(375)
  const app = new DOMParser().parseFromString(markup, 'text/html').getElementById('app')!
  document.body.append(app)
  onTestFinished(() => app.remove())
  const result = app.querySelector<HTMLElement>('#result')!
  const heading = result.querySelector<HTMLElement>('#outcome')!
  const damage = result.querySelector<HTMLElement>('#damage')!

  expect(result.checkVisibility(visibilityOptions)).toBe(false)
  result.hidden = false
  for (const outcome of OUTCOMES) {
    heading.textContent = copy.outcomes[outcome]
    expectVisibleSingleLine(heading)
  }
  damage.hidden = false
  for (const count of [1, 2]) {
    damage.textContent = damageLine(count)
    expectVisibleSingleLine(damage)
  }
})
