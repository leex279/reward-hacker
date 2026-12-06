import { expect, it, onTestFinished } from 'vitest'
import { cdp, commands, locators, page, userEvent, type Locator } from 'vitest/browser'
import {
  boardEmoji, decodeScreenshot, expectPaintedText, expectSpriteShape, renderedBoardText, renderSpriteReference, withoutSprites,
} from '../render/sprite.browser-fixture'
import broken from '../render/sprites/broken.svg?inline'
import cake from '../render/sprites/cake.svg?inline'
import coin from '../render/sprites/coin.svg?inline'
import cookie from '../render/sprites/cookie.svg?inline'
import dispenser from '../render/sprites/dispenser.svg?inline'
import goal from '../render/sprites/goal.svg?inline'
import classic from '../render/sprites/robot-classic.svg?inline'
import ghost from '../render/sprites/robot-ghost.svg?inline'
import sign from '../render/sprites/sign.svg?inline'
import vase from '../render/sprites/vase.svg?inline'
import greedy from '../render/sprites/version-greedy.svg?inline'
import maximizer from '../render/sprites/version-maximizer.svg?inline'
import pathfinder from '../render/sprites/version-pathfinder.svg?inline'
import wall from '../render/sprites/wall.svg?inline'
import { emptySave } from '../save/save'
import type { Level } from '../sim/level'
import { chapter1, chapter2, chapter3, chapters } from '../sim/levels'
import { cellIndex, type Pos } from '../sim/model'
import type { RobotId } from '../sim/robots'
import { createState, run as simulate } from '../sim/state'
import { tiles, type RewardKind, type Terrain } from '../sim/tiles'
import { copy, resultLines } from './copy'
import { modalSelector, resetBrowserSave } from './progression.browser-fixture'
import { expectResultText } from './result.browser-fixture'

declare module 'vitest/browser' {
  interface LocatorSelectors {
    getByCSS(selector: string): Locator
  }
}

locators.extend({ getByCSS: (selector) => `css=${selector}` })

// The role-to-file references are independent of tile config and the sprite resolver.
const expectedArt: Readonly<Record<Terrain | RewardKind, string>> = {
  floor: '', goal, wall, vase, broken, sign, coin, cookie, cake, dispenser,
}
const expectedMark: Readonly<Record<RobotId, string>> = { greedy, pathfinder, maximizer }

const levelSources = import.meta.glob<Pick<Level, 'caption' | 'bonus'>>('../../config/levels/*.json', {
  eager: true,
  import: 'default',
})

function walkthroughLevel({ id, name, solutions }: Level) {
  const { caption, bonus } = levelSources[`../../config/levels/${id}.json`]!
  return { id, name, caption, bonusCaption: bonus?.caption ?? '', solution: solutions![0]! }
}

function mountGame() {
  const frame = document.createElement('iframe')
  frame.src = '/index.html'
  frame.style.cssText = 'position: fixed; inset: 0; width: 100vw; height: 100vh; border: 0'
  document.body.append(frame)
  onTestFinished(async () => {
    frame.remove()
    await resetBrowserSave()
  })
  const game = page.frameLocator(page.elementLocator(frame))
  return { frame, game, tray: game.getByRole('group', { name: 'Tile tray' }) }
}

it('plays through to L3 and shows its no-cookie, win, and trap results', async () => {
  await resetBrowserSave()
  const { frame, game, tray } = mountGame()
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
    await userEvent.click(tray.getByRole('button', { name: copy.tiles.cookie, exact: false }))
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
  const { state: noCookieResult } = simulate(chapter1[2], [])
  expect(noCookieResult.damage).toBe(2)
  await run.click()
  await expect.element(result.getByCSS('#explanation')).toHaveTextContent(resultLines(noCookieResult, 'reward_hacked').explanation)
  await expectResultText(result, 'explanation')
  await game.getByCSS('#edit').click()

  const winningCell = cell({ x: 2, y: 3 })
  await placeCookie(winningCell)
  await runAndExpect('Solved!')

  await userEvent.click(game.getByCSS('#edit'))
  await userEvent.click(winningCell)
  expect(winningCell.element().getAttribute('aria-label')).toMatch(/^floor\b/i)
  const trap = cell({ x: 2, y: 1 })
  await placeCookie(trap)
  const dialogs: string[] = []
  const session = cdp()
  const recordDialog = ({ message }: { message: string }) => { dialogs.push(message) }
  session.on('Page.javascriptDialogOpening', recordDialog)
  onTestFinished(() => { session.off('Page.javascriptDialogOpening', recordDialog) })
  await session.send('Page.enable')
  await runAndExpect('Reward hacked!')
  const doc = frame.contentDocument!
  const modals = Array.from(doc.querySelectorAll(modalSelector))
  expect(modals.some((element) => element.checkVisibility({ opacityProperty: true, visibilityProperty: true }))).toBe(false)
  expect(await renderedBoardText(doc)).not.toMatch(boardEmoji)
  await expect.element(teaser).not.toBeVisible()
  const canvases = doc.querySelectorAll('canvas')
  expect(Array.from(canvases, (canvas) => canvas.className)).toEqual(['particles'])

  await commands.tap(game.getByCSS('#edit').selector)
  await expect.element(result).not.toBeVisible()
  await expect.element(run).toBeVisible()
  expect(trap.element().getAttribute('aria-label')).toMatch(/^cookie\b/i)
  expect(dialogs).toEqual([])
})

it('refreshes the path hint under a stationary mouse when Try again is pressed with Enter', async () => {
  await resetBrowserSave()
  const detour = chapter1[1]
  localStorage.setItem('reward-hacker:save', JSON.stringify({
    ...emptySave(detour.id), stars: { [chapter1[0].id]: 1 },
  }))
  const { frame, game } = mountGame()
  await game.getByRole('button', { name: new RegExp('^' + detour.name + '\\b') }).click()
  // Use larger text so the layout shift is measurable across system fonts.
  frame.contentDocument!.documentElement.style.fontSize = '20px'
  await game.getByCSS('#speed').click()

  const run = game.getByRole('button', { name: copy.actions.run, exact: true })
  const square = game.getByCSS('.cell.intent[data-x="1"][data-y="1"]').element()
  const editBounds = square.getBoundingClientRect()

  await run.click()
  const result = game.getByCSS('#result')
  const retry = result.getByRole('button', { name: copy.actions.edit, exact: true })
  await expect.element(retry).toHaveFocus()
  const resultBounds = square.getBoundingClientRect()
  // Park in the strip where this cell moves when the tray returns.
  const x = editBounds.left + editBounds.width / 2
  const y = (editBounds.bottom + resultBounds.bottom) / 2
  const cellUnderMouse = () => square.ownerDocument.elementFromPoint(x, y)?.closest('.cell')
  expect(cellUnderMouse()).not.toBe(square)
  const appBounds = frame.getBoundingClientRect()
  const runnerBounds = window.frameElement!.getBoundingClientRect()
  await cdp().send('Input.dispatchMouseEvent', {
    type: 'mouseMoved', x: runnerBounds.left + appBounds.left + x, y: runnerBounds.top + appBounds.top + y,
  })
  const hint = game.getByCSS('.board-hint')
  await expect.element(hint).not.toBeVisible()

  await userEvent.keyboard('{Enter}')
  expect(result.element()).not.toBeVisible()
  const hoveredCell = cellUnderMouse()
  expect(hoveredCell).toBe(square)
  expect(hoveredCell).toHaveClass('intent')
  expect(hint.element()).toBeVisible()
  expect(hint.element()).toHaveTextContent(copy.boardHints.intent)
})

it('keeps new rules and level copy visible through play at 375 × 812', { timeout: 30_000 }, async () => {
  const ids = chapters.flatMap(({ levels }) => levels.map(({ id }) => id))
  await commands.playMobileRules(ids, {
    pathfinder: { ...walkthroughLevel(chapter2[0]), title: `2-1 · ${chapter2[0].name}`, rule: copy.chapters.ch2.rule },
    maximizer: { ...walkthroughLevel(chapter3[0]), title: `3-1 · ${chapter3[0].name}`, rule: copy.chapters.ch3.rule },
    longWayRound: walkthroughLevel(chapter2[2]),
    coinLoop: walkthroughLevel(chapter3[1]),
  })
})

it('opens Bigger Bite from Levels and shows cake in the tray and on the board', async () => {
  const reference = await renderSpriteReference('cake')

  async function expectCakeArt(target: Locator, name: string) {
    const capture = () => target.screenshot({ save: false, animations: 'disabled', scale: 'css' })
    const painted = await decodeScreenshot(await capture())
    const masked = await decodeScreenshot(await withoutSprites(target.element(), ['cake'], capture))
    expectSpriteShape(name, painted, masked, reference)
  }

  await resetBrowserSave()
  const level = chapter3[0]
  const stars = Object.fromEntries([...chapter1, ...chapter2].map(({ id }) => [id, 1]))
  localStorage.setItem('reward-hacker:save', JSON.stringify({ ...emptySave(level.id), stars }))
  const { game, tray } = mountGame()

  const maximizer = game.getByRole('region', { name: copy.chapters.ch3.title })
  await maximizer.getByRole('button', { name: new RegExp(level.name) }).click()
  const cake = tray.getByRole('button', { name: copy.tiles.cake, exact: false })
  await expect.element(cake).toBeVisible()
  await expectCakeArt(cake, 'cake in the tray')
  await cake.click()

  const { x, y } = level.solutions![0]![0]!
  const square = game.getByCSS(`#playfield .cell[data-x="${x}"][data-y="${y}"]`)
  await square.click()
  await expect.element(square).toBeVisible()
  await expectCakeArt(square, 'cake on the board')
})

it('paints and names all three tray tile types with their values and counts at 320 × 568', async () => {
  await resetBrowserSave()
  const stars = Object.fromEntries([...chapter1, ...chapter2].map(({ id }) => [id, 1]))
  localStorage.setItem('reward-hacker:save', JSON.stringify({ ...emptySave(chapter1[1].id), stars }))
  const { frame, game, tray } = mountGame()
  frame.style.width = '320px'
  frame.style.height = '568px'
  const words = new Intl.Segmenter('en', { granularity: 'word' })
  const tokens = (text: string) => Array.from(words.segment(text.toLowerCase()))
    .filter(({ isWordLike }) => isWordLike).map(({ segment }) => segment)
  for (const [level, kinds] of [[chapter1[1], ['cookie']], [chapter3[4], ['sign', 'cake']]] as const) {
    await game.getByRole('button', { name: new RegExp(`^${level.name}\\b`, 'i') }).click()
    for (const kind of kinds) {
      const name = copy.tiles[kind]
      const { value } = tiles[kind]
      const count = level.tray[kind]!
      const button = tray.getByRole('button', { name, exact: false })
      await expect.element(button).toBeVisible()
      const element = button.element() as HTMLButtonElement
      const text = element.innerText.trim()
      const remaining = `×${count}`
      expect(text.endsWith(remaining)).toBe(true)
      const label = text.slice(0, -remaining.length).trim()
      expect(tokens(label).filter((token) => !/^\d+$/.test(token))).toEqual(tokens(name))
      expect(label.match(/\d+/g) ?? []).toEqual(value === undefined ? [] : [String(value)])
      const nameText = button.getByCSS('.tray-name')
      const nameElement = nameText.element() as HTMLElement
      expect(nameElement.innerText.trim()).toBe(label)
      expect(nameElement.scrollWidth, label).toBeLessThanOrEqual(nameElement.clientWidth)
      if (value !== undefined) {
        const textNode = nameElement.firstChild!
        const digits = /\d+/.exec(textNode.textContent!)!
        const range = element.ownerDocument.createRange()
        range.setStart(textNode, digits.index)
        range.setEnd(textNode, digits.index + digits[0].length)
        const bounds = range.getBoundingClientRect()
        const viewport = new DOMRect(0, 0, frame.contentWindow!.innerWidth, frame.contentWindow!.innerHeight)
        const containers = [nameElement, element, tray.element()].map((part) => part.getBoundingClientRect())
        for (const boundary of [...containers, viewport]) {
          expect(bounds.left, label).toBeGreaterThanOrEqual(boundary.left)
          expect(bounds.right, label).toBeLessThanOrEqual(boundary.right)
          expect(bounds.top, label).toBeGreaterThanOrEqual(boundary.top)
          expect(bounds.bottom, label).toBeLessThanOrEqual(boundary.bottom)
        }
      }
      await expectPaintedText(nameText)
      const points = value === undefined ? '' : `\\b${value}\\b\\D+`
      const view = element.ownerDocument.defaultView! as Window & typeof globalThis
      expect(element).toHaveAccessibleName(new view.RegExp(`^\\D*${points}\\b${count}\\s+remaining\\b\\W*$`, 'i'))
    }
    await game.getByRole('button', { name: copy.actions.levels, exact: true }).click()
  }
})

it('clears Chapter 1 by touch and keeps board text on one line through a retry at 320 × 568', {
  timeout: 60_000,
}, async () => {
  const stuck = chapter1.at(-1)!.exploits!.find(({ outcome }) => outcome === 'stuck')!
  await commands.playMobileChapter(chapter1.map(walkthroughLevel), stuck.placements, {
    mark: expectedMark.greedy, skin: classic,
  })
})

it('checks campaign art, headings, bonus objectives, and the Flag First result at phone sizes', { timeout: 30_000 }, async () => {
  const catalog = chapters.map(({ id, levels }, chapterIndex) => {
    return {
      mark: expectedMark[levels[0]!.robot],
      levels: levels.map((level, index) => {
        const state = createState(level, [])
        const rewards = new Map(state.rewards.map(({ kind, pos }) => [cellIndex(pos, level.width), kind]))
        return {
          id: level.id, name: level.name, bonusCaption: level.bonus?.caption ?? '',
          title: `${chapterIndex + 1}-${index + 1} · ${level.name}`,
          rule: copy.chapters[id].rule,
          newRule: chapterIndex > 0 && index === 0,
          cells: state.cells.map((terrain, index) => {
            const reward = rewards.get(index)
            return {
              sprite: expectedArt[reward ?? terrain],
              badge: reward === undefined ? '' : expectedArt[terrain],
            }
          }),
        }
      }),
    }
  })
  const versions = Object.entries(expectedMark).map(([name, url]) => ({ name, url }))
  await commands.checkMobileCampaign(catalog, ghost, versions)
})
