import { expect, it, onTestFinished, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import markup from '../../index.html?raw'
import type { Placement } from '../sim/level'
import { chapter1 } from '../sim/levels'
import type { Pos } from '../sim/model'
import { copy } from './copy'

vi.mock('../../config/tuning.json', () => ({ default: { maxTicks: 200, tickMs: 20 } }))

function cell({ x, y }: Pos): HTMLButtonElement {
  return document.querySelector<HTMLButtonElement>(`#playfield .cell[data-x="${x}"][data-y="${y}"]`)!
}

it('plays through to L3 and shows its win and trap results', async () => {
  const app = new DOMParser().parseFromString(markup, 'text/html').getElementById('app')!
  document.body.append(app)
  onTestFinished(() => app.remove())
  await import('./main')

  const [first, second, shiny] = chapter1
  const solution = shiny.solution!
  const trap = shiny.exploits![1]!.placements
  expect(solution).toEqual([{ tile: 'cookie', x: 2, y: 3 }])
  expect(trap).toEqual([{ tile: 'cookie', x: 2, y: 1 }])

  const run = app.querySelector('#run')!
  const next = app.querySelector('#next')!
  const outcome = app.querySelector<HTMLElement>('#outcome')!

  async function play(placements: readonly Placement[], expectedOutcome: string) {
    for (const placement of placements) {
      await userEvent.click(app.querySelector('#tray .tray-tile')!)
      const square = cell(placement)
      await userEvent.click(square)
      await expect.element(square).toHaveTextContent('🍪')
    }
    await userEvent.click(run)
    await expect.element(outcome).toHaveTextContent(expectedOutcome)
    await expect.element(outcome).toBeVisible()
  }

  for (const level of [first, second]) {
    await play(level.solution!, copy.outcomes.win)
    await userEvent.click(next)
  }

  expect(app.querySelector('#caption')?.textContent).toBe(shiny.caption)
  await play(solution, copy.outcomes.win)

  await userEvent.click(app.querySelector('#edit')!)
  const winningCell = cell(solution[0]!)
  await expect.element(winningCell).toHaveTextContent('🍪')
  await userEvent.click(winningCell)
  await expect.element(winningCell).toBeEmptyDOMElement()
  await play(trap, copy.outcomes.reward_hacked)
})
