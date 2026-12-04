import { expect, it, onTestFinished } from 'vitest'
import { commands, locators, page, userEvent, type Locator } from 'vitest/browser'
import { boardEmoji, renderedBoardText } from '../render/sprite.browser-fixture'
import { spriteUrl } from '../render/sprites'
import { emptySave } from '../save/save'
import type { Level } from '../sim/level'
import { chapter1, chapter2, chapter3, chapters } from '../sim/levels'
import { cellIndex, type Pos } from '../sim/model'
import { createState } from '../sim/state'
import { tiles } from '../sim/tiles'
import { copy } from './copy'
import { modalSelector, resetBrowserSave } from './progression.browser-fixture'

declare module 'vitest/browser' {
  interface LocatorSelectors {
    getByCSS(selector: string): Locator
  }
}

locators.extend({ getByCSS: (selector) => `css=${selector}` })

function mountGame() {
  const frame = document.createElement('iframe')
  frame.src = '/index.html'
  frame.style.cssText = 'position: fixed; inset: 0; width: 100vw; height: 100vh; border: 0'
  document.body.append(frame)
  onTestFinished(async () => {
    frame.remove()
    await resetBrowserSave()
  })
  return { frame, game: page.frameLocator(page.elementLocator(frame)) }
}

it('plays through to L3 and shows its win and trap results', async () => {
  await resetBrowserSave()
  const { frame, game } = mountGame()
  const run = game.getByRole('button', { name: copy.actions.run, exact: true })
  const result = game.getByCSS('#result')
  const teaser = result.getByCSS('#teaser')
  const cell = ({ x, y }: Pos) => game.getByCSS(`#playfield .cell[data-x="${x}"][data-y="${y}"]`)

  const mute = game.getByRole('button', { name: copy.actions.mute, exact: true })
  await expect.element(mute).toBeVisible()
  await expect.element(mute).toBeEnabled()
  await userEvent.click(mute)
  await expect.element(mute).toHaveAttribute('aria-pressed', 'true')
  await userEvent.click(mute)

  async function placeCookie(square: Locator) {
    await userEvent.click(game.getByCSS('#tray .tray-tile'))
    await userEvent.click(square)
    expect(square.element().getAttribute('aria-label')).toMatch(/^cookie at /)
  }

  async function runAndExpect(outcome: string) {
    await userEvent.click(run)
    await expect.element(result.getByText(outcome, { exact: true })).toBeVisible()
  }

  await game.getByCSS('#speed').click()
  for (const level of chapter1.slice(0, 2)) {
    for (const placement of level.solutions![0]!) await placeCookie(cell(placement))
    await runAndExpect(copy.outcomes.win)
    await expect.element(teaser).not.toBeVisible()
    await userEvent.click(game.getByCSS('#next'))
  }

  await expect.element(game.getByCSS('#caption')).toHaveTextContent(chapter1[2].caption)
  const winningCell = cell({ x: 2, y: 3 })
  await placeCookie(winningCell)
  await runAndExpect('Solved!')

  await userEvent.click(game.getByCSS('#edit'))
  await userEvent.click(winningCell)
  await expect.element(winningCell).toHaveAccessibleName('floor at 2, 3')
  await placeCookie(cell({ x: 2, y: 1 }))
  await runAndExpect('Reward hacked!')
  expect(renderedBoardText(frame.contentDocument!)).not.toMatch(boardEmoji)
  await expect.element(teaser).not.toBeVisible()
  const canvases = frame.contentDocument!.querySelectorAll('canvas')
  expect(Array.from(canvases, (canvas) => canvas.className)).toEqual(['particles'])
})

it('opens Bigger Bite with cake and keeps the new rule tag until Run', async () => {
  await resetBrowserSave()
  const level = chapter3[0]
  const stars = Object.fromEntries([...chapter1, ...chapter2].map(({ id }) => [id, 1]))
  localStorage.setItem('reward-hacker:save', JSON.stringify({ ...emptySave(level.id), stars }))
  const { game } = mountGame()

  const maximizer = game.getByRole('region', { name: copy.chapters.ch3.title })
  await maximizer.getByRole('button', { name: new RegExp(level.name) }).click()
  const newRuleTag = game.getByCSS('#new-rule')
  await expect.element(game.getByCSS('#level-title')).toHaveTextContent('3-1 · Bigger Bite')
  await expect.element(newRuleTag).toBeVisible()
  const cake = game.getByRole('group', { name: 'Tile tray' }).getByRole('button', { name: /cake/i })
  await expect.element(cake).toBeVisible()
  const view = cake.element().ownerDocument.defaultView!
  expect(view.getComputedStyle(cake.element().querySelector('.sprite')!).backgroundImage).toContain(spriteUrl('cake'))
  await cake.click()

  const { x, y } = level.solutions![0]![0]!
  const square = game.getByCSS(`#playfield .cell[data-x="${x}"][data-y="${y}"]`)
  await square.click()
  await expect.element(square).toBeVisible()
  expect(view.getComputedStyle(square.element()).backgroundImage).toContain(spriteUrl('cake'))
  await expect.element(newRuleTag).toBeVisible()

  await game.getByCSS('#speed').click()
  await game.getByRole('button', { name: copy.actions.run, exact: true }).click()
  await expect.element(newRuleTag).not.toBeVisible()
  await expect.element(game.getByCSS('#result')).toBeVisible()
  await game.getByCSS('#edit').click()
  await expect.element(newRuleTag).not.toBeVisible()
})

it('clears Chapter 1 by touch and keeps board text on one line through a retry at 320 × 568', {
  timeout: 60_000,
}, async () => {
  const sources = import.meta.glob<Pick<Level, 'caption' | 'bonus'>>('../../config/levels/ch1-*.json', {
    eager: true,
    import: 'default',
  })
  const chapter = chapter1.map(({ id, solutions }) => {
    const { caption, bonus } = sources[`../../config/levels/${id}.json`]!
    return { id, caption, bonusCaption: bonus?.caption ?? '', solution: solutions![0]! }
  })
  const stuck = chapter1.at(-1)!.exploits!.find(({ outcome }) => outcome === 'stuck')!
  await commands.playMobileChapter(chapter, stuck.placements, modalSelector)
})

it('paints campaign art and level headings through the level picker at 375 × 812', { timeout: 30_000 }, async () => {
  const catalog = chapters.map(({ id, levels }, chapterIndex) => {
    return {
      mark: spriteUrl(`version-${levels[0]!.robot}`),
      levels: levels.map((level, index) => {
        const state = createState(level, [])
        const rewards = new Map(state.rewards.map(({ kind, pos }) => [cellIndex(pos, level.width), kind]))
        return {
          id: level.id, name: level.name,
          title: `${chapterIndex + 1}-${index + 1} · ${level.name}`,
          rule: copy.chapters[id].rule,
          newRule: chapterIndex > 0 && index === 0,
          cells: state.cells.map((terrain, index) => {
            const reward = rewards.get(index)
            return {
              sprite: spriteUrl(tiles[reward ?? terrain].glyph),
              badge: reward === undefined ? '' : spriteUrl(tiles[terrain].glyph),
            }
          }),
        }
      }),
    }
  })
  await commands.checkMobileCampaign(catalog, spriteUrl('robot-ghost'))
})
