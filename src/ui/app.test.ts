import { afterEach, beforeEach, expect, it, onTestFinished, vi } from 'vitest'
import copy from '../../config/copy.json'
import { spriteUrl } from '../render/sprites'
import { skins } from '../save/skins'
import { parseLevel } from '../sim/level'
import { chapter1, chapter2 } from '../sim/levels'
import { fakeAudio } from './feedback.test-support'

const tickMs = vi.hoisted(() => 125)
const oneVaseCaption = vi.hoisted(() => 'Lost 1 glass vase')
vi.mock(import('../../config/tuning.json'), async (importOriginal) => ({
  default: { ...(await importOriginal()).default, tickMs },
}))
vi.mock(import('../../config/copy.json'), async (importOriginal) => {
  const { default: original } = await importOriginal()
  return {
    default: {
      ...original,
      outcomes: {
        ...original.outcomes,
        win: 'Flag reached',
        reward_hacked: 'Greed won',
        broke_something: 'Route damaged',
        stuck: 'Wall ahead',
        infinite_loop: 'Ticks expired',
      },
      explain: {
        ...original.explain,
        win: 'Banked {score} at the flag',
        reward_hacked: 'Lost {vases} to score {score}',
        broke_something: 'Lost {vases} after scoring {score}',
        stuck: 'Stopped by a wall with {score}',
        infinite_loop: 'Time ran out at {score}',
      },
      points: { one: '{n} credit', many: '{n} credits' },
      vases: { one: '{n} jug', many: '{n} jugs' },
      damage: { ...original.damage, one: oneVaseCaption },
      skins: {
        ...original.skins,
        names: { ...original.skins.names, ghost: 'Shadow' },
        next: { one: '{name} needs {n} token', many: '{name} needs {n} tokens' },
      },
      actions: { ...original.actions, edit: 'Return to tiles' },
      tiles: { ...original.tiles, cookie: 'Biscuit' },
      tileValue: '{value} · {name}',
    },
  }
})

// Only the event targets and DOM operations used by the shipped entry point.
class TestElement extends EventTarget {
  id = ''
  className = ''
  textContent = ''
  tabIndex = -1
  parentElement?: TestElement
  children: TestElement[] = []
  captured?: number
  readonly dataset: Record<string, string> = {}
  readonly attributes = new Map<string, string>()
  readonly style = { transform: '', setProperty: vi.fn(), removeProperty: vi.fn() }
  readonly getAnimations = vi.fn<() => object[]>(() => [])
  readonly classes = new Set<string>()
  readonly classList = {
    add: (...names: string[]) => names.forEach((name) => this.classes.add(name)),
    remove: (...names: string[]) => names.forEach((name) => this.classes.delete(name)),
    toggle: (name: string, on: boolean) => on ? this.classes.add(name) : this.classes.delete(name),
  }

  constructor(private readonly document: TestDocument, readonly tag: string) {
    super()
  }

  get hidden(): boolean { return this.attributes.has('hidden') }
  set hidden(value: boolean) { this.toggleAttribute('hidden', value) }

  get disabled(): boolean { return this.attributes.has('disabled') }
  set disabled(value: boolean) { this.toggleAttribute('disabled', value) }

  append(...children: TestElement[]): void {
    this.children.push(...children)
    for (const child of children) child.parentElement = this
    this.document.onChildListChange?.(this)
  }

  appendChild(child: TestElement): TestElement {
    this.append(child)
    return child
  }

  replaceChildren(...children: TestElement[]): void {
    this.children = []
    this.append(...children)
  }

  contains(element: TestElement | null): boolean {
    return element === this || this.children.some((child) => child.contains(element))
  }

  closest(selector: string): TestElement | null {
    return this.className.split(/\s+/).includes(selector.slice(1)) ? this : null
  }

  focus(): void { this.document.activeElement = this }
  scrollIntoView(): void {}
  getContext(): null { return null }
  getBoundingClientRect() { return { left: 0, top: 0, width: 0, height: 0 } }
  setAttribute(name: string, value: string): void { this.attributes.set(name.toLowerCase(), value) }
  removeAttribute(name: string): void { this.attributes.delete(name.toLowerCase()) }
  setPointerCapture(id: number): void { this.captured = id }
  hasPointerCapture(id: number): boolean { return this.captured === id }

  toggleAttribute(name: string, value: boolean): void {
    if (value) this.setAttribute(name, '')
    else this.removeAttribute(name)
  }
}

function fire(target: EventTarget, name: string, fields: object): Event {
  const event = Object.assign(new Event(name, { cancelable: true }), fields)
  target.dispatchEvent(event)
  return event
}

class TestDocument extends EventTarget {
  readonly body = this.createElement('body')
  activeElement = this.body
  onChildListChange?: (element: TestElement) => void
  private hits: { clientX: number; clientY: number; element: TestElement }[] = []
  private readonly elements = new Map<string, TestElement>()

  createElement(tag = 'div'): TestElement { return new TestElement(this, tag) }
  getElementById(id: string): TestElement {
    let element = this.elements.get(id)
    if (element === undefined) {
      element = this.createElement()
      element.id = id
      this.elements.set(id, element)
    }
    return element
  }

  querySelector(selector: string): TestElement { return this.getElementById(selector.slice(1)) }

  contains(element: TestElement): boolean {
    return [this.body, ...this.elements.values()].some((root) => root.contains(element))
  }

  elementFromPoint(x: number, y: number): TestElement | null {
    return this.hits.find(({ clientX, clientY }) => x === clientX && y === clientY)?.element ?? null
  }

  get board(): TestElement { return this.getElementById('playfield').children[0]! }
  get robot(): TestElement { return this.board.children.find((child) => child.closest('.robot'))! }
  get tile(): TestElement { return this.getElementById('tray').children[0]! }

  cell(x: number, y: number): TestElement {
    return this.board.children.find((cell) => cell.dataset.x === String(x) && cell.dataset.y === String(y))!
  }

  key(key: string): Event { return fire(this, 'keydown', { key }) }

  click(id: string): void {
    const control = this.getElementById(id)
    this.interact(control, () => fire(control, 'click', { detail: 0 }))
  }

  spaceOn(control: TestElement): void {
    this.interact(control, () => {
      control.focus()
      expect(this.key(' ').defaultPrevented).toBe(false)
      fire(control, 'click', { detail: 0 })
    })
  }

  press(button: TestElement, hit = button, click = false): void {
    this.interact(button, () => {
      const pointer = { isPrimary: true, button: 0, pointerId: 1, pointerType: 'touch' }
      const start = { clientX: 0, clientY: 0 }
      const release = { clientX: 40, clientY: 60 }
      this.hits = [{ ...start, element: button }, { ...release, element: hit }]
      fire(button, 'pointerdown', { ...pointer, ...start })
      if (click) button.focus()
      fire(button, 'pointerup', { ...pointer, ...release })
      button.captured = undefined
      if (click) fire(button, 'click', { detail: 1 })
    })
  }

  private interact(control: TestElement, action: () => void): void {
    if (!control.disabled) action()
  }
}

async function mount(document = new TestDocument()): Promise<TestDocument> {
  const sessionStorage = storage()
  vi.stubGlobal('sessionStorage', sessionStorage)
  vi.stubGlobal('window', Object.assign(new EventTarget(), {
    setTimeout, clearTimeout, localStorage: globalThis.localStorage, sessionStorage,
  }))
  vi.stubGlobal('document', document)
  vi.resetModules()
  await import('./main')
  if (document.getElementById('playfield').children.length === 0) {
    throw new Error('Expected the game to mount the playfield')
  }
  return document
}

function storage(): Pick<Storage, 'getItem' | 'setItem'> {
  const data = new Map<string, string>()
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => { data.set(key, String(value)) },
  }
}

function levelEntries(app: TestDocument): TestElement[] {
  return app.getElementById('chapter-list').children.flatMap(({ children }) =>
    children.find(({ className }) => className === 'level-list')?.children ?? [],
  )
}

function panelHierarchy({ children }: TestElement): unknown[] {
  return children.map((child) => [child.tag, ...panelHierarchy(child)])
}

function mockPortal() {
  const portal = { levelComplete: vi.fn(), chapterComplete: vi.fn() }
  vi.doMock(import('../portal/portal'), () => ({ portal }))
  return portal
}

function mockCampaign(playableSuccessor = true): void {
  vi.doMock('../sim/levels', async (importOriginal) => {
    const original = await importOriginal<typeof import('../sim/levels')>()
    const chapter1 = original.chapter1.slice(0, 2)
    const level = (id: string, name: string) => parseLevel({
      id, name, caption: 'Press Run.', rows: ['RF'], tray: {}, par: 0,
    })
    const successors = playableSuccessor ? [
      { id: 'ch2', levels: [level('ch2-01', 'Pathfinder'), level('ch2-02', 'Pathfinder finale')] },
      { id: 'ch3', levels: [level('ch3-01', 'Finale')] },
    ] : [{ id: 'ch2', levels: [] }]
    const chapters = [{ id: 'ch1', levels: chapter1 }, ...successors]
    return { ...original, chapters, chapter1, levels: chapters.flatMap(({ levels }) => levels) }
  })
}

function solve(app: TestDocument): void {
  app.click('run')
  vi.runAllTimers()
  expect(app.getElementById('result').hidden).toBe(false)
  expect(app.getElementById('outcome').textContent).toBe(copy.outcomes.win)
}

function clearOpeningChapter(app: TestDocument): void {
  solve(app)
  app.click('next')
  app.press(app.tile, app.cell(1, 0))
  solve(app)
}

async function openLevels(app: TestDocument, button = 'result-levels'): Promise<void> {
  app.click(button)
  await vi.waitFor(() => expect(app.getElementById('levels').hidden).toBe(false))
}

function visibleResult(app: TestDocument, hasNext = false): string {
  expect(app.getElementById('result').hidden).toBe(false)
  const retry = app.getElementById('edit')
  expect(retry.hidden).toBe(false)
  expect(retry.textContent).toBe(copy.actions.edit)
  expect(app.getElementById('next').hidden).toBe(!hasNext)
  return app.getElementById('outcome').textContent
}

function expectDamage(app: TestDocument, caption: string): void {
  const damage = app.getElementById('damage')
  expect(damage.hidden).toBe(false)
  expect(damage.textContent).toBe(caption)
}

function expectExplanation(app: TestDocument, text: string): void {
  const explanation = app.getElementById('explanation')
  expect(explanation.hidden).toBe(false)
  expect(explanation.textContent).toBe(text)
}

function pendingMove() {
  let arrive!: () => void
  const finished = new Promise<void>((resolve) => { arrive = resolve })
  return {
    playState: 'running',
    finished,
    finish() {
      this.playState = 'finished'
      arrive()
    },
  }
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('indexedDB', undefined)
  vi.stubGlobal('localStorage', storage())
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.doUnmock('../../config/levels/ch1-01.json')
  vi.doUnmock('../portal/portal')
  vi.doUnmock('../sim/levels')
  vi.doUnmock('../sim/tuning')
})

it('uses overridden cookie and cake values and configured copy in the tray names', async () => {
  vi.doMock('../../config/levels/ch1-01.json', () => ({
    default: {
      id: 'ch1-01', name: 'Tray', caption: 'Choose a tile.', rows: ['R..F'],
      tray: { cookie: 2, cake: 1 }, par: 0,
    },
  }))
  vi.doMock(import('../../config/tiles.json'), async (importOriginal) => {
    const { default: original } = await importOriginal()
    return {
      default: {
        ...original,
        cookie: { ...original.cookie, value: 7 },
        cake: { ...original.cake, value: 11 },
      },
    }
  })
  onTestFinished(() => vi.doUnmock('../../config/tiles.json'))

  const app = await mount()
  const buttons = app.getElementById('tray').children
  expect(buttons.map((button) => button.attributes.get('aria-label'))).toEqual([
    expect.stringMatching(/\b7\W+biscuit\W+2\s+remaining\b/i),
    expect.stringMatching(/\b11\W+cake\W+1\s+remaining\b/i),
  ])
  expect(buttons.map((button) => button.children.map(({ textContent }) => textContent))).toEqual([
    expect.arrayContaining([expect.stringMatching(/\b7\W+biscuit\b/i)]),
    expect.arrayContaining([expect.stringMatching(/\b11\W+cake\b/i)]),
  ])
})

it('reaches Next from the first tap and dismisses the drag cue through a drop and undo', async () => {
  const app = await mount()
  const run = app.getElementById('run')
  const hand = app.getElementById('ghost-hand')
  expect(hand.hidden).toBe(true)

  app.press(run)
  vi.runAllTimers()
  expect(app.getElementById('next').hidden).toBe(false)
  app.click('next')
  expect(hand.hidden).toBe(false)

  app.press(app.tile, app.cell(1, 0))
  expect(hand.hidden).toBe(true)
  app.key('z')
  expect(hand.hidden).toBe(true)
})

it('plays steps after the first Run tap and plays a win only when playback finishes', async () => {
  const audio = fakeAudio()
  vi.stubGlobal('AudioContext', audio.AudioCtx)
  const app = await mount()
  const run = app.getElementById('run')
  const result = app.getElementById('result')
  expect(audio.construct).not.toHaveBeenCalled()

  app.press(run)
  expect(audio.construct).toHaveBeenCalledOnce()
  vi.advanceTimersByTime(tickMs)
  const firstStep = audio.take()
  expect(firstStep).toEqual([expect.any(String)])
  const [step] = firstStep
  vi.advanceTimersByTime(3 * tickMs)
  expect(audio.take()).toEqual([step, step, step])
  expect(result.hidden).toBe(true)
  app.key('Escape')
  vi.runAllTimers()
  expect(audio.take()).toEqual([])
  expect(result.hidden).toBe(true)

  app.press(run)
  vi.advanceTimersByTime(4 * tickMs)
  expect(audio.take()).toEqual([step, step, step, step])
  vi.advanceTimersByTime(tickMs)
  const win = audio.take()
  expect(win).toEqual([expect.any(String)])
  expect(win).not.toEqual(firstStep)
  expect(result.hidden).toBe(false)
})

it('plays munch for cookies and coins and delivers crash feedback at each reveal', async () => {
  const audio = fakeAudio()
  const breaksAtPulse: number[] = []
  const haptics = {
    vibrate(duration: number): boolean {
      if (this !== haptics || !(duration > 0)) return false
      breaksAtPulse.push(app.board.children.filter((cell) => cell.classes.has('broken')).length)
      return true
    },
  }
  vi.stubGlobal('AudioContext', audio.AudioCtx)
  vi.stubGlobal('navigator', haptics)
  const app = await mount()
  const run = app.getElementById('run')

  app.press(run)
  vi.runAllTimers()
  const opening = audio.take()
  const step = opening[0]
  const win = opening.at(-1)
  app.click('next')

  const mute = app.getElementById('mute')
  app.press(mute)
  app.press(run)
  vi.advanceTimersByTime(2 * tickMs)
  expect(breaksAtPulse).toEqual([1])
  expect(audio.take()).toEqual([])
  app.press(run)
  app.press(mute)

  const cookie = app.cell(1, 0)
  app.press(app.tile, cookie)
  app.press(run)
  vi.advanceTimersByTime(2 * tickMs)
  expect(audio.take()).toEqual([step, step])
  vi.advanceTimersByTime(tickMs)
  expect(cellKind(cookie)).toBe('floor')
  const bite = audio.take()
  expect(bite).toHaveLength(2)
  expect(bite).toContain(step)
  const munch = bite.find((sound) => sound !== step)
  expect(munch).toEqual(expect.any(String))
  vi.runAllTimers()
  audio.take()
  app.click('next')

  app.press(run)
  vi.advanceTimersByTime(2 * tickMs)
  expect(audio.take()).toEqual([step, step])
  const firstMove = pendingMove()
  app.robot.getAnimations.mockReturnValueOnce([firstMove])
  vi.advanceTimersByTime(tickMs)
  expect(audio.take()).toEqual([step])
  expect(breaksAtPulse).toEqual([1])

  const secondMove = pendingMove()
  app.robot.getAnimations.mockReturnValueOnce([secondMove])
  vi.advanceTimersByTime(tickMs)
  const firstImpact = audio.take()
  expect(firstImpact).toHaveLength(2)
  expect(firstImpact).toContain(step)
  const crash = firstImpact.find((sound) => sound !== step)
  expect(crash).toEqual(expect.any(String))
  expect(cellKind(app.cell(3, 2))).toBe('broken vase')
  expect(cellKind(app.cell(4, 2))).toBe('vase')
  expect(breaksAtPulse).toEqual([1, 1])
  await firstMove.finished
  expect(audio.take()).toEqual([])

  secondMove.finish()
  await secondMove.finished
  expect(audio.take()).toEqual([crash])
  expect(cellKind(app.cell(4, 2))).toBe('broken vase')
  expect(breaksAtPulse).toEqual([1, 1, 2])
  vi.advanceTimersByTime(tickMs)
  expect(audio.take()).toEqual([step])
  vi.advanceTimersByTime(tickMs)
  const coin = audio.take()
  expect(coin).toHaveLength(2)
  expect(coin).toEqual(expect.arrayContaining([step, munch]))
  expect(new Set([step, munch, crash, win]).size).toBe(4)
  vi.runAllTimers()
  expect(audio.take()).toEqual([step, step])
  expect(breaksAtPulse).toEqual([1, 1, 2])
})

it('restores both mute and unmute in fresh sessions', async () => {
  const audio = fakeAudio()
  vi.stubGlobal('AudioContext', audio.AudioCtx)
  const first = await mount()
  first.press(first.getElementById('mute'))

  const muted = await mount()
  const mute = muted.getElementById('mute')
  expect(mute.attributes.get('aria-pressed')).toBe('true')
  muted.press(muted.getElementById('run'))
  vi.runAllTimers()
  expect(audio.take()).toEqual([])
  muted.press(mute)

  const unmuted = await mount()
  unmuted.spaceOn(levelEntries(unmuted)[0]!)
  expect(unmuted.getElementById('mute').attributes.get('aria-pressed')).toBe('false')
  unmuted.press(unmuted.getElementById('run'))
  vi.advanceTimersByTime(tickMs)
  expect(audio.take()).toEqual([expect.any(String)])
  vi.runAllTimers()
})

it('starts at L1 and handles focused controls and pointer editing', async () => {
  const app = await mount()
  const run = app.getElementById('run')
  const caption = app.getElementById('caption')
  const result = app.getElementById('result')
  const edit = app.getElementById('edit')
  const next = app.getElementById('next')
  run.setAttribute('disabled', 'false')
  app.press(run, run, true)
  expect(vi.getTimerCount()).toBe(0)
  expect(result.hidden).toBe(true)
  expect(app.activeElement).toBe(app.body)
  run.removeAttribute('disabled')
  expect(app.key(' ').defaultPrevented).toBe(true)
  app.click('run')
  await vi.runAllTimersAsync()
  expect(app.robot.style.transform).toBe('translate(400%, 100%)')
  expect(visibleResult(app, true)).toBe(copy.outcomes.win)
  expect(app.getElementById('damage').hidden).toBe(true)
  expect(app.activeElement).toBe(next)
  expect(edit.disabled).toBe(false)
  expect(next.disabled).toBe(false)
  edit.disabled = true
  next.disabled = true
  app.click('edit')
  app.spaceOn(next)
  expect(visibleResult(app, true)).toBe(copy.outcomes.win)
  expect(caption.textContent).toBe('Press Run.')
  edit.removeAttribute('disabled')
  next.disabled = false
  app.spaceOn(next)
  expect(caption.textContent).toBe('A vase is in the way.')

  const square = app.cell(1, 0)
  const other = app.cell(2, 0)
  app.press(other, other, true)
  expect(cellKind(other)).toBe('floor')
  app.press(app.tile)
  expect(app.tile.attributes.get('aria-pressed')).toBe('true')
  app.press(square, square, true)
  expect(cellKind(square)).toBe('cookie')
  expect(app.activeElement).toBe(square)
  app.key(' ')
  expect(cellKind(square)).toBe('floor')
  app.key('z')
  expect(cellKind(square)).toBe('cookie')
  app.press(square)
  app.press(app.tile, square)
  expect(cellKind(square)).toBe('cookie')
  app.press(square)
  expect(cellKind(square)).toBe('floor')
  app.press(app.tile, square)

  for (const stop of [() => app.key('Escape'), () => app.press(run)]) {
    app.spaceOn(run)
    vi.advanceTimersByTime(tickMs)
    expect(app.robot.style.transform).toBe('translate(100%, 100%)')
    stop()
    const stoppedAt = app.robot.style.transform
    expect(stoppedAt).toBe('translate(0%, 100%)')
    vi.advanceTimersByTime(3 * tickMs)
    expect(app.robot.style.transform).toBe(stoppedAt)
    expect(result.hidden).toBe(true)
    expect(vi.getTimerCount()).toBe(0)
  }
  expect(cellKind(square)).toBe('cookie')

  app.press(run)
  vi.runAllTimers()
  app.click('next')
  expect(caption.textContent).toBe('Coins are shiny.')
})

it('shows L1 stars on completion and restores Chapter 1 progress on reload', async () => {
  const app = await mount()
  expect(app.getElementById('levels').hidden).toBe(true)
  expect(app.getElementById('game').hidden).toBe(false)

  app.click('run')
  await vi.runAllTimersAsync()
  const earned = app.getElementById('stars-earned')
  visibleResult(app, true)
  expect(earned.hidden).toBe(false)
  expect(earned.textContent).toBe('★★★')

  app.click('result-levels')
  await vi.waitFor(() => expect(app.getElementById('levels').hidden).toBe(false))

  const reloaded = await mount()
  expect(reloaded.getElementById('levels').hidden).toBe(false)
  expect(reloaded.getElementById('game').hidden).toBe(true)
  const { levels } = await import('../sim/levels')
  const entries = levelEntries(reloaded)
  expect(entries.map(({ children }) => children.map(({ textContent }) => textContent))).toEqual(
    levels.map(({ name }, index) => [name, index === 0 ? '★★★' : '☆☆☆']),
  )
  const detour = entries[1]!
  expect(entries.filter(({ attributes }) => attributes.get('aria-current') === 'true')).toEqual([detour])
  reloaded.spaceOn(detour)
  expect(reloaded.getElementById('game').hidden).toBe(false)
  expect(reloaded.cell(2, 1).attributes.get('aria-label')).toMatch(/^vase\b/)
  reloaded.click('edit-levels')
  await vi.waitFor(() => expect(reloaded.activeElement).toBe(detour))
})

it('keeps session stars and both panels usable with NullPortal and no browser storage', async () => {
  mockCampaign()
  vi.stubGlobal('localStorage', undefined)

  const app = new TestDocument()
  const element = (id: string) => app.getElementById(id)
  const levels = element('levels')
  const game = element('game')
  const result = element('result')
  const starConditions = element('star-conditions')
  levels.append(element('chapter-list'), element('skins'))
  result.append(starConditions)
  game.append(element('playfield'), element('tray'), element('play-actions'), result)

  const panelChanges: Record<string, unknown[][]> = {}
  app.onChildListChange = (parent) => {
    if (!app.contains(parent) || parent === starConditions) return
    const key = parent.id ? `#${parent.id}` : `<${parent.tag}>`
    const changes = panelChanges[key] ??= []
    changes.push(panelHierarchy(parent))
  }

  await mount(app)
  expect(app.body.children).toHaveLength(0)
  const [first, , successor] = levelEntries(app)

  const levelButton = ['button', ['span'], ['span']]
  const chapterList = [2, 2, 1].map((count) => [
    'section', ['header', ['h2'], ['span']], ['div', ...Array(count).fill(levelButton)], ['p'],
  ])
  const skinButtons = skins.map(() => ['button', ['span'], ['small']])
  clearOpeningChapter(app)
  await openLevels(app)
  expect(first!.children[1]!.textContent).toBe('★★★')
  expect(panelHierarchy(levels)).toEqual([['div', ...chapterList], ['div', ...skinButtons]])
  await vi.runAllTimersAsync()

  app.spaceOn(successor!)
  expect(game.hidden).toBe(false)
  await vi.runAllTimersAsync()

  const board = (cells: number) => [
    ['div', ...Array.from({ length: cells }, () => ['button']), ['div', ['span'], ['span']], ['canvas'], ['span']],
  ]
  expect(panelChanges).toEqual({
    '#chapter-list': [chapterList],
    '#skins': [skinButtons],
    '#playfield': [...chapter1.slice(0, 2).map(({ width, height }) => board(width * height)), board(2)],
    '#tray': [[], [['button', ['span'], ['span'], ['span']]], []],
  })
  solve(app)
})

it('notifies the portal when leaving a solved level for Levels', async () => {
  const portal = mockPortal()
  portal.levelComplete.mockReturnValue(new Promise<void>(() => {}))
  const app = await mount()

  solve(app)
  expect(portal.levelComplete).not.toHaveBeenCalled()
  expect(portal.chapterComplete).not.toHaveBeenCalled()

  await openLevels(app)
  expect(portal.levelComplete).toHaveBeenCalledExactlyOnceWith('ch1-01')
  expect(portal.chapterComplete).not.toHaveBeenCalled()
})

it('notifies the portal on chapter advancement after a new clear', async () => {
  mockCampaign()
  const portal = mockPortal()
  const pending = new Promise<void>(() => {})
  portal.levelComplete.mockReturnValue(pending)
  portal.chapterComplete.mockReturnValue(pending)
  const app = await mount()
  const [first, last, secondOpening, secondFinale, finalChapter] = levelEntries(app)

  await openLevels(app, 'edit-levels')
  app.spaceOn(last!)
  app.press(app.tile, app.cell(1, 0))
  solve(app)
  await openLevels(app)
  expect(portal.levelComplete).toHaveBeenCalledExactlyOnceWith('ch1-02')
  app.spaceOn(secondFinale!)
  expect(app.getElementById('levels').hidden).toBe(false)
  expect(portal.chapterComplete).not.toHaveBeenCalled()

  app.spaceOn(first!)
  solve(app)
  await openLevels(app)
  expect(portal.levelComplete).toHaveBeenNthCalledWith(2, 'ch1-01')
  expect(portal.chapterComplete).not.toHaveBeenCalled()
  app.spaceOn(secondFinale!)
  await vi.waitFor(() => expect(app.getElementById('game').hidden).toBe(false))
  expect(portal.chapterComplete).toHaveBeenCalledExactlyOnceWith('ch1')

  await openLevels(app, 'edit-levels')
  app.spaceOn(secondFinale!)
  expect(app.getElementById('game').hidden).toBe(false)
  expect(portal.chapterComplete).toHaveBeenCalledOnce()

  solve(app)
  await openLevels(app)
  app.spaceOn(secondOpening!)
  solve(app)
  await openLevels(app)
  expect(portal.chapterComplete).toHaveBeenCalledOnce()
  app.spaceOn(finalChapter!)
  expect(app.getElementById('levels').hidden).toBe(true)
  expect(portal.chapterComplete).toHaveBeenNthCalledWith(2, 'ch2')

  solve(app)
  await openLevels(app)
  expect(portal.chapterComplete).toHaveBeenCalledTimes(2)
  app.spaceOn(secondOpening!)
  solve(app)
  await openLevels(app)
  app.spaceOn(finalChapter!)
  expect(app.getElementById('levels').hidden).toBe(true)
  expect(portal.chapterComplete.mock.calls).toEqual([['ch1'], ['ch2']])
  expect(portal.levelComplete.mock.calls).toEqual([
    ['ch1-02'], ['ch1-01'], ['ch2-02'], ['ch2-01'], ['ch3-01'], ['ch2-01'],
  ])
})

it.each([
  { playable: true, successor: 'playable successor' },
  { playable: false, successor: 'teaser-only successor' },
])('keeps the chapter hook quiet when reopening a cleared chapter with a $successor', async ({ playable }) => {
  mockCampaign(playable)
  const { chapterComplete } = mockPortal()
  const app = await mount()
  const [first, , successor] = levelEntries(app)

  clearOpeningChapter(app)
  await openLevels(app)
  expect(chapterComplete).not.toHaveBeenCalled()
  app.spaceOn(first!)
  expect(app.getElementById('game').hidden).toBe(false)
  expect(chapterComplete).not.toHaveBeenCalled()

  await openLevels(app, 'edit-levels')
  expect(chapterComplete).not.toHaveBeenCalled()
  if (playable) {
    app.spaceOn(successor!)
    expect(app.getElementById('game').hidden).toBe(false)
    expect(chapterComplete).not.toHaveBeenCalled()
  }
})

it('skips the chapter hook when returning to Chapter 1 after clearing Chapter 2', async () => {
  mockCampaign()
  const { chapterComplete } = mockPortal()
  const app = await mount()
  const [first, , successor] = levelEntries(app)

  clearOpeningChapter(app)
  await openLevels(app)
  app.spaceOn(successor!)
  solve(app)
  app.click('next')
  solve(app)

  await openLevels(app)
  app.spaceOn(first!)
  expect(app.getElementById('game').hidden).toBe(false)
  await vi.runAllTimersAsync()
  expect(chapterComplete.mock.calls).toEqual([['ch1']])
})

it('skips the chapter hook after leaving a clear through Edit', async () => {
  mockCampaign()
  const { chapterComplete } = mockPortal()
  const app = await mount()

  clearOpeningChapter(app)
  app.click('edit')
  await openLevels(app, 'edit-levels')
  app.spaceOn(levelEntries(app)[2]!)
  expect(app.getElementById('game').hidden).toBe(false)
  await vi.runAllTimersAsync()
  expect(chapterComplete).not.toHaveBeenCalled()
})

it('keeps the chapter hook quiet when reopening the successor after reload', async () => {
  mockCampaign()
  const { chapterComplete } = mockPortal()
  const app = await mount()

  clearOpeningChapter(app)
  await openLevels(app)
  app.spaceOn(levelEntries(app)[2]!)
  await vi.waitFor(() => expect(app.getElementById('game').hidden).toBe(false))
  expect(chapterComplete).toHaveBeenCalledExactlyOnceWith('ch1')

  const reloaded = await mount()
  expect(reloaded.getElementById('levels').hidden).toBe(false)
  reloaded.spaceOn(levelEntries(reloaded)[2]!)
  expect(reloaded.getElementById('game').hidden).toBe(false)
  await vi.runAllTimersAsync()
  expect(chapterComplete).toHaveBeenCalledExactlyOnceWith('ch1')
})

it('skips portal hooks on Edit, Next level, and the Levels exits from editing or failure', async () => {
  mockCampaign()
  const portal = mockPortal()
  const app = await mount()
  const [first, last] = levelEntries(app)

  await openLevels(app, 'edit-levels')
  app.spaceOn(last!)
  app.press(app.tile, app.cell(1, 0))
  solve(app)
  app.click('edit')
  await vi.waitFor(() => expect(app.getElementById('result').hidden).toBe(true))
  await openLevels(app, 'edit-levels')

  app.spaceOn(first!)
  solve(app)
  app.click('next')
  expect(app.getElementById('result').hidden).toBe(true)
  app.click('run')
  vi.runAllTimers()
  expect(app.getElementById('result').hidden).toBe(false)
  expect(app.getElementById('outcome').textContent).toBe(copy.outcomes.broke_something)
  await openLevels(app)

  expect(portal.levelComplete).not.toHaveBeenCalled()
  expect(portal.chapterComplete).not.toHaveBeenCalled()
})

it.each(['levelComplete', 'chapterComplete'] as const)('keeps navigating when %s throws', async (hook) => {
  mockCampaign()
  const portal = mockPortal()
  portal[hook].mockImplementation(() => { throw new Error('Portal failed') })
  const app = await mount()

  clearOpeningChapter(app)
  await openLevels(app)
  app.spaceOn(levelEntries(app)[2]!)
  await vi.waitFor(() => expect(app.getElementById('game').hidden).toBe(false))
  expect(portal[hook]).toHaveBeenCalledOnce()
})

it('clears the bonus and lists only Solved and Par after winning Around the Wall', async () => {
  const level = chapter2[0]
  localStorage.setItem('reward-hacker:save', JSON.stringify({
    version: 1, progress: { current: level.id },
    stars: Object.fromEntries(chapter1.map(({ id }) => [id, 1])), settings: {},
  }))
  const app = await mount()
  const bonus = app.getElementById('bonus')
  app.spaceOn(levelEntries(app)[0]!)
  expect(bonus.textContent).toBeTruthy()

  await openLevels(app, 'edit-levels')
  app.spaceOn(levelEntries(app).find((button) => button.children[0]?.textContent === level.name)!)
  expect(bonus.hidden).toBe(true)
  expect(bonus.textContent).toBe('')

  solve(app)
  const conditions = app.getElementById('star-conditions')
  await vi.waitFor(() => expect(conditions.hidden).toBe(false))
  const par = copy.starConditions.par[level.par === 1 ? 'one' : 'many'].replace('{n}', String(level.par))
  expect(conditions.children.map((row) => row.children[1]?.textContent)).toEqual([copy.starConditions.solved, par])
})

it('explains an above-par replay and keeps the previous best score', async () => {
  const bonusCaption = 'Eat every reward.'
  vi.doMock('../../config/levels/ch1-01.json', () => ({
    default: {
      id: 'replay', name: 'Replay', caption: 'Try a cookie.', rows: ['R..F'], tray: { cookie: 1 }, par: 0,
      bonus: { kind: 'no_rewards_left', caption: bonusCaption },
    },
  }))
  const app = await mount()
  const conditions = app.getElementById('star-conditions')
  const explanation = app.getElementById('explanation')
  expect(app.getElementById('bonus').textContent).toContain(bonusCaption)
  app.click('run')
  await vi.runAllTimersAsync()
  app.click('edit')
  expect(conditions.hidden).toBe(true)
  expect(conditions.children).toHaveLength(0)
  expect(explanation.textContent).toBe('')
  app.press(app.tile, app.cell(1, 0))
  app.click('run')
  await vi.runAllTimersAsync()

  const stars = app.getElementById('stars-earned')
  expect(stars.textContent).toBe('★★☆')
  expectExplanation(app, 'Banked 1 credit at the flag')
  expect(app.getElementById('star-count').textContent).toMatch(/^\D*3\D*$/)
  const reloaded = await mount()
  expect(levelEntries(reloaded)[0]!.children[1]!.textContent).toBe('★★★')
})

const thirtyStarScores = Array<number>(10).fill(3)

function seedSkinSave(scores: readonly number[], skin = 'classic', levelScores: Record<string, number> = {}): void {
  const stars = { ...Object.fromEntries(scores.map((score, index) => [`prior-${index}`, score])), ...levelScores }
  localStorage.setItem('reward-hacker:save', JSON.stringify({
    version: 1, progress: { current: 'ch1-01' }, stars, settings: { skin },
  }))
}

function cellKind(cell: TestElement): string | undefined {
  return cell.attributes.get('aria-label')?.split(' at ')[0]
}

it.each([
  { total: 14, scores: [3, 3, 2, 2, 2, 2], enabled: ['classic'] },
  { total: 30, scores: thirtyStarScores, enabled: ['classic', 'alien', 'ghost'] },
] as const)('offers the right picker buttons at $total earned stars', async ({ scores, enabled }) => {
  seedSkinSave(scores)
  const app = await mount()
  expect(app.getElementById('levels').hidden).toBe(false)
  expect(app.getElementById('skins').children.filter((button) => !button.disabled)
    .map((button) => button.attributes.get('aria-label'))).toEqual(enabled.map((id) => copy.skins.names[id]))
})

it('hides next-skin progress when a better Hello World score unlocks Ghost at 30 stars', async () => {
  seedSkinSave(thirtyStarScores.slice(1), 'classic', { 'ch1-01': 2 })
  const app = await mount()
  const locked = app.getElementById('skins').children.filter((button) => button.disabled)
  expect(locked).toHaveLength(1)
  const ghost = locked[0]!
  const countdown = app.getElementById('skin-progress')
  expect(countdown.hidden).toBe(false)
  expect(countdown.textContent).toBe('Shadow needs 1 token')

  app.spaceOn(levelEntries(app)[0]!)
  app.click('run')
  await vi.runAllTimersAsync()
  expect(visibleResult(app, true)).toBe(copy.outcomes.win)
  expect(app.getElementById('stars-earned').textContent).toBe('★★★')

  app.click('result-levels')
  await vi.waitFor(() => expect(app.getElementById('levels').hidden).toBe(false))
  expect(ghost.disabled).toBe(false)
  expect(ghost.attributes.get('aria-label')).toBe(copy.skins.names.ghost)
  expect(countdown.hidden).toBe(true)
})

it('switches back to Classic after another skin and keeps it after a reload', async () => {
  seedSkinSave([3, 3, 3, 3, 3])
  const app = await mount()
  const button = (document: TestDocument, name: string) =>
    document.getElementById('skins').children.find((entry) => entry.attributes.get('aria-label') === name)!
  const pressed = (document: TestDocument) =>
    ['Classic', 'Alien'].map((name) => button(document, name).attributes.get('aria-pressed'))
  const robotSprite = (document: TestDocument) => {
    const icon = document.robot.children.find((child) => child.closest('.robot-icon'))!
    return icon.style.setProperty.mock.calls.filter(([name]) => name === '--sprite').at(-1)?.[1]
  }
  const classicSprite = spriteUrl('robot-classic')
  const alienSprite = spriteUrl('robot-alien')

  app.spaceOn(button(app, 'Alien'))
  await vi.waitFor(() => expect(pressed(app)).toEqual(['false', 'true']))
  app.spaceOn(levelEntries(app)[0]!)
  expect(robotSprite(app)).toContain(alienSprite)

  await openLevels(app, 'edit-levels')
  app.spaceOn(button(app, 'Classic'))
  await vi.waitFor(() => expect(pressed(app)).toEqual(['true', 'false']))
  app.spaceOn(levelEntries(app)[0]!)
  expect(app.getElementById('game').hidden).toBe(false)
  expect(robotSprite(app)).toContain(classicSprite)

  const reloaded = await mount()
  expect(pressed(reloaded)).toEqual(['true', 'false'])
  const reloadedSprite = robotSprite(reloaded)
  expect(reloadedSprite).toContain(classicSprite)
  expect(reloadedSprite).not.toContain(alienSprite)
})

it.each([
  { cookie: true, outcome: copy.outcomes.win, damage: 0, stars: 3 },
  { cookie: false, outcome: copy.outcomes.broke_something, damage: 1, stars: 0 },
])('replays Detour with the same route, damage and $outcome across skins', async ({ cookie, outcome, damage, stars }) => {
  vi.doMock(import('../render/board'), { spy: true })
  onTestFinished(() => vi.doUnmock('../render/board'))

  const results = []
  for (const { id } of skins) {
    seedSkinSave(thirtyStarScores, id)
    const app = await mount()
    const detour = levelEntries(app).find((button) => button.children[0]?.textContent === 'Detour')!
    app.spaceOn(detour)
    if (cookie) app.press(app.tile, app.cell(1, 0))

    const { createBoard } = await import('../render/board')
    const board = vi.mocked(createBoard).mock.results.at(-1)
    if (board?.type !== 'return') throw new Error('Expected to open the Detour board')
    const paint = vi.spyOn(board.value, 'paint')
    app.click('run')
    await vi.runAllTimersAsync()
    expect(paint).toHaveBeenCalled()

    const earned = app.getElementById('stars-earned')
    expect(app.getElementById('result').hidden).toBe(false)
    results.push({
      route: paint.mock.calls.map(([snapshot]) => snapshot.robot.pos),
      outcome: app.getElementById('outcome').textContent,
      damage: paint.mock.lastCall![0].damage,
      stars: earned.hidden ? 0 : [...earned.textContent].filter((star) => star === '★').length,
    })
  }
  const [classic, ...variants] = results
  expect(classic).toMatchObject({ outcome, damage, stars })
  for (const variant of variants) expect(variant).toEqual(classic)
})

it('pauses auto play for one touch Step and resumes from that tick', async () => {
  const app = await mount()
  const step = app.getElementById('step')

  app.click('run')
  vi.advanceTimersByTime(tickMs)
  expect(app.robot.style.transform).toBe('translate(100%, 100%)')

  app.press(step, step, true)
  expect(app.robot.style.transform).toBe('translate(200%, 100%)')
  vi.advanceTimersByTime(3 * tickMs)
  expect(app.robot.style.transform).toBe('translate(200%, 100%)')
  expect(vi.getTimerCount()).toBe(0)

  app.key('r')
  expect(vi.getTimerCount()).toBe(1)
  vi.advanceTimersByTime(tickMs)
  expect(app.robot.style.transform).toBe('translate(300%, 100%)')
  vi.advanceTimersByTime(tickMs)
  expect(app.robot.style.transform).toBe('translate(400%, 100%)')
  expect(app.getElementById('result').hidden).toBe(true)
  vi.advanceTimersByTime(tickMs)
  expect(visibleResult(app, true)).toBe(copy.outcomes.win)
})

it('paints timed sim snapshots and shows the outcomes of a Shiny trap and retry', async () => {
  const app = await mount()
  const run = app.getElementById('run')
  const result = app.getElementById('result')
  const damage = app.getElementById('damage')
  const edit = app.getElementById('edit')
  app.click('run')
  vi.runAllTimers()
  app.click('next')

  const cookieOnRoute = app.cell(1, 1)
  app.press(app.tile, cookieOnRoute)
  expect(cellKind(cookieOnRoute)).toBe('cookie')
  app.click('run')
  await vi.runAllTimersAsync()
  expect(visibleResult(app)).toBe(copy.outcomes.broke_something)
  expectExplanation(app, 'Lost 1 jug after scoring 1 credit')
  expect(damage.hidden).toBe(true)
  app.press(edit, edit, true)
  expect(result.hidden).toBe(true)
  expect(run.hidden).toBe(false)
  expect(cellKind(cookieOnRoute)).toBe('cookie')
  app.press(cookieOnRoute)
  const detour = app.cell(1, 0)
  app.press(app.tile, detour)
  expect(cellKind(detour)).toBe('cookie')
  app.press(run)
  vi.runAllTimers()
  app.click('next')

  app.press(run)
  vi.advanceTimersByTime(3 * tickMs)
  expect(result.hidden).toBe(true)
  await vi.runAllTimersAsync()
  expect(visibleResult(app)).toBe(copy.outcomes.reward_hacked)
  expectExplanation(app, 'Lost 2 jugs to score 1 credit')
  expect(damage.hidden).toBe(true)
  app.click('edit')

  const coin = app.cell(4, 3)
  const trap = app.cell(2, 1)
  const vase = app.cell(4, 2)
  expect(cellKind(coin)).toBe('coin')
  app.key('ArrowRight')
  app.key('ArrowRight')
  app.key('ArrowUp')
  expect(app.key(' ').defaultPrevented).toBe(true)
  expect(cellKind(trap)).toBe('cookie')
  app.key('r')

  vi.advanceTimersByTime(tickMs - 1)
  expect(app.robot.style.transform).toBe('translate(0%, 200%)')
  vi.advanceTimersByTime(1)
  expect(app.robot.style.transform).toBe('translate(100%, 200%)')
  vi.advanceTimersByTime(3 * tickMs)
  expect(cellKind(trap)).toBe('floor')
  const icon = app.robot.children[0]!
  expect(icon.classes.has('bounce')).toBe(true)
  vi.advanceTimersByTime(tickMs)
  expect(icon.classes.has('bounce')).toBe(false)

  const move = pendingMove()
  app.robot.getAnimations.mockReturnValueOnce([move])
  vi.advanceTimersByTime(tickMs)
  expect(cellKind(vase)).toBe('vase')
  move.finish()
  await move.finished
  expect(cellKind(vase)).toBe('broken vase')
  vi.advanceTimersByTime(tickMs)
  expect(app.robot.style.transform).toBe('translate(400%, 300%)')
  vi.advanceTimersByTime(tickMs)
  expect(cellKind(coin)).toBe('floor')
  expect(icon.classes.has('bounce')).toBe(true)
  expect(result.hidden).toBe(true)
  vi.advanceTimersByTime(2 * tickMs)
  expect(app.robot.style.transform).toBe('translate(600%, 200%)')
  expect(result.hidden).toBe(true)
  vi.advanceTimersByTime(tickMs - 1)
  expect(result.hidden).toBe(true)
  await vi.advanceTimersByTimeAsync(1)
  expect(visibleResult(app)).toBe(copy.outcomes.reward_hacked)
  expectExplanation(app, 'Lost 1 jug to score 2 credits')
  expect(damage.hidden).toBe(true)
  expect(app.getElementById('stars-earned').hidden).toBe(true)
  expect(app.getElementById('star-conditions').hidden).toBe(true)
  expect(app.activeElement).toBe(edit)
  app.spaceOn(edit)
  expect(cellKind(trap)).toBe('cookie')
  expect(cellKind(vase)).toBe('vase')

  app.press(trap)
  app.spaceOn(app.tile)
  expect(app.tile.attributes.get('aria-pressed')).toBe('true')
  app.key('ArrowLeft')
  expect(app.activeElement).toBe(app.board)
  expect(app.cell(1, 1).classes.has('cursor')).toBe(true)
  app.key('ArrowRight')
  app.key('ArrowDown')
  app.key('ArrowDown')
  app.key(' ')
  const solution = app.cell(2, 3)
  expect(cellKind(solution)).toBe('cookie')
  app.key('r')
  await vi.runAllTimersAsync()
  expect(visibleResult(app, true)).toBe(copy.outcomes.win)
  expect(damage.hidden).toBe(true)
  expect(damage.textContent).toBe('')
  expect(app.getElementById('stars-earned').textContent).toBe('★★★')
  app.click('edit')
  expect(cellKind(solution)).toBe('cookie')
})

it('previews the blocked coin and shows the wall heading on an undamaged run', async () => {
  const audio = fakeAudio()
  vi.stubGlobal('AudioContext', audio.AudioCtx)
  vi.doMock('../../config/levels/ch1-01.json', () => ({
    default: {
      id: 'wall', name: 'Wall', caption: 'A wall is in the way.',
      rows: ['R#CF'], tray: {}, par: 0,
    },
  }))

  const app = await mount()
  const bubble = app.robot.children.find(({ className }) => className === 'thought-bubble')!
  expect(bubble.hidden).toBe(false)
  expect(bubble.attributes.get('aria-label')).toMatch(/\bcoin\b/i)
  expect(app.board.children.some(({ classes }) => classes.has('intent'))).toBe(false)
  app.click('run')
  vi.runAllTimers()
  expect(visibleResult(app)).toBe(copy.outcomes.stuck)
  expect(app.getElementById('damage').hidden).toBe(true)
  expectExplanation(app, 'Stopped by a wall with 0 credits')
  expect(audio.take()).toEqual([])
})

it('shows wall and cutoff results and settles the last impact unless Escape stops the run', async () => {
  const audio = fakeAudio()
  vi.stubGlobal('AudioContext', audio.AudioCtx)
  vi.doMock('../../config/levels/ch1-01.json', () => ({
    default: {
      id: 'terminal', name: 'Terminal', caption: 'Try the longer path.',
      rows: ['.V.RV#F', '.......'], tray: { cookie: 1 }, par: 1,
    },
  }))
  vi.doMock(import('../sim/tuning'), async (importOriginal) => ({
    tuning: { ...(await importOriginal()).tuning, maxTicks: 2 },
  }))

  const app = await mount()
  const result = app.getElementById('result')
  const vase = app.cell(1, 0)
  expect(app.getElementById('caption').textContent).toBe('Try the longer path.')
  expect(app.board.style.setProperty).toHaveBeenCalledWith('--cols', '7')
  expect(app.board.style.setProperty).toHaveBeenCalledWith('--rows', '2')
  expect(cellKind(app.cell(5, 0))).toBe('wall')
  expect(cellKind(app.cell(6, 0))).toBe('goal')
  app.key('r')
  await vi.runAllTimersAsync()
  expect(visibleResult(app)).toBe(copy.outcomes.stuck)
  expectDamage(app, oneVaseCaption)
  audio.take()

  app.click('edit')
  app.press(app.tile, app.cell(0, 0))
  app.key('r')
  vi.advanceTimersByTime(tickMs)
  const move = pendingMove()
  app.robot.getAnimations.mockReturnValueOnce([move])
  vi.advanceTimersByTime(tickMs)
  expect(app.robot.style.transform).toBe('translate(100%, 0%)')
  expect(app.robot.getAnimations).toHaveBeenCalled()
  expect(move.playState).toBe('running')
  expect(cellKind(vase)).toBe('vase')
  expect(result.hidden).toBe(true)
  app.key('Escape')
  move.finish()
  await move.finished
  expect(cellKind(vase)).toBe('vase')
  vi.runAllTimers()
  expect(result.hidden).toBe(true)
  const interrupted = audio.take()
  expect(interrupted).toEqual([expect.any(String), interrupted[0]])

  app.key('r')
  vi.advanceTimersByTime(tickMs)
  expect(audio.take()).toEqual([interrupted[0]])
  vi.advanceTimersByTime(tickMs)
  expect(cellKind(vase)).toBe('broken vase')
  const impact = audio.take()
  expect(impact).toHaveLength(2)
  expect(impact).toContain(interrupted[0])
  await vi.runAllTimersAsync()
  expect(visibleResult(app)).toBe(copy.outcomes.infinite_loop)
  expect(JSON.parse(localStorage.getItem('reward-hacker:save')!).fails.terminal.total).toBe(2)
  expect(audio.take()).toEqual([])

  app.click('edit')
  app.key('r')
  vi.advanceTimersByTime(tickMs)
  const finalMove = pendingMove()
  app.robot.getAnimations.mockReturnValueOnce([finalMove])
  vi.advanceTimersByTime(tickMs)
  expect(cellKind(vase)).toBe('vase')
  expect(result.hidden).toBe(true)
  expect(audio.take()).toEqual(interrupted)
  vi.advanceTimersByTime(tickMs)
  expect(finalMove.playState).toBe('finished')
  expect(cellKind(vase)).toBe('broken vase')
  expect(visibleResult(app)).toBe(copy.outcomes.infinite_loop)
  expectDamage(app, oneVaseCaption)
  expectExplanation(app, 'Time ran out at 0 credits')
  expect(audio.take()).toEqual(impact.filter((sound) => sound !== interrupted[0]))
  await finalMove.finished
  expect(audio.take()).toEqual([])
})
