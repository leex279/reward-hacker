import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import markup from '../../index.html?raw'
import type { Outcome } from '../sim/state'

const { labels, tickMs } = vi.hoisted(() => ({
  tickMs: 125,
  labels: {
    win: 'Fixture victory',
    broke_something: 'Fixture damage',
    reward_hacked: 'Fixture exploit',
    stuck: 'Fixture wall',
    infinite_loop: 'Fixture cutoff',
  } satisfies Record<Outcome, string>,
}))

vi.mock('../../config/tuning.json', () => ({ default: { maxTicks: 200, tickMs } }))
vi.mock('../../config/copy.json', async (importOriginal) => {
  const { default: config } = await importOriginal<{ default: object }>()
  return { default: { ...config, outcomes: labels } }
})

const modules = import.meta.glob(['/src/ui/*.ts', '!/src/ui/*.test.ts'])

// Only the event targets and DOM operations used by the shipped entry point.
class TestElement extends EventTarget {
  className = ''
  textContent = ''
  hidden: boolean
  tabIndex: number
  disabled = false
  parentElement?: TestElement
  children: TestElement[] = []
  captured?: number
  readonly dataset: Record<string, string> = {}
  readonly attributes = new Map<string, string>()
  private readonly styleProperties = new Map<string, string>()
  readonly style = {
    transform: '',
    setProperty: (name: string, value: string, priority = ''): void => {
      if (priority !== '' && priority.toLowerCase() !== 'important') return
      this.styleProperties.set(name, value)
    },
    getPropertyValue: (name: string): string => this.styleProperties.get(name) ?? '',
  }
  readonly getAnimations = vi.fn<() => object[]>(() => [])
  readonly classes = new Set<string>()
  readonly classList = {
    remove: (...names: string[]) => names.forEach((name) => this.classes.delete(name)),
    toggle: (name: string, on: boolean) => on ? this.classes.add(name) : this.classes.delete(name),
  }

  constructor(private readonly document: TestDocument, tag = 'div', attrs = '') {
    super()
    this.hidden = /\shidden(?:\s|$)/.test(attrs)
    this.tabIndex = Number(/\btabindex="(-?\d+)"/i.exec(attrs)?.[1] ?? (tag === 'button' ? 0 : -1))
  }

  append(...children: TestElement[]): void {
    this.children.push(...children)
    for (const child of children) child.parentElement = this
  }

  replaceChildren(...children: TestElement[]): void {
    this.children = []
    this.append(...children)
  }

  contains(element: TestElement): boolean {
    return element === this || this.children.some((child) => child.contains(element))
  }

  closest(selector: string): TestElement | null {
    return this.className.split(/\s+/).includes(selector.slice(1)) ? this : null
  }

  focus(): void { this.document.activeElement = this }
  setAttribute(name: string, value: string): void { this.attributes.set(name, value) }
  setPointerCapture(id: number): void { this.captured = id }
  hasPointerCapture(id: number): boolean { return this.captured === id }
}

function fire(target: EventTarget, name: string, fields: object): Event {
  const event = Object.assign(new Event(name, { cancelable: true }), fields)
  target.dispatchEvent(event)
  return event
}

class TestDocument extends EventTarget {
  readonly body = this.createElement()
  activeElement = this.body
  private hit?: TestElement
  private readonly elements = new Map(
    Array.from(markup.matchAll(/<(\w+)\b([^>]*\bid="([^"]+)"[^>]*)>/g),
      ([, tag, attrs, id]) => [id!, new TestElement(this, tag, attrs)]),
  )

  createElement(): TestElement { return new TestElement(this) }
  getElementById(id: string): TestElement { return this.elements.get(id)! }
  querySelector(selector: string): TestElement { return this.getElementById(selector.slice(1)) }
  elementFromPoint(): TestElement | undefined { return this.hit }

  get board(): TestElement { return this.getElementById('playfield').children[0]! }
  get robot(): TestElement { return this.board.children.at(-1)! }
  get tile(): TestElement { return this.getElementById('tray').children[0]! }

  cell(x: number, y: number): TestElement {
    return this.board.children.find((cell) => cell.dataset.x === String(x) && cell.dataset.y === String(y))!
  }

  key(key: string): Event { return fire(this, 'keydown', { key }) }

  click(id: string): void {
    fire(this.getElementById(id), 'click', { detail: 0 })
  }

  spaceOn(control: TestElement): void {
    control.focus()
    expect(this.key(' ').defaultPrevented).toBe(false)
    fire(control, 'click', { detail: 0 })
  }

  press(button: TestElement, hit = button, click = false): void {
    const pointer = { isPrimary: true, button: 0, pointerId: 1, clientX: 0, clientY: 0 }
    fire(button, 'pointerdown', pointer)
    if (click) button.focus()
    this.hit = hit
    fire(button, 'pointerup', pointer)
    button.captured = undefined
    if (click) fire(button, 'click', { detail: 1 })
  }
}

async function mount(): Promise<TestDocument> {
  const src = /<script\b(?=[^>]*\btype=["']module["'])[^>]*\bsrc=["']([^"']+)["']/.exec(markup)?.[1]
  const entry = src && modules[src]
  if (!entry) throw new Error('Expected a game module entry in index.html')
  const document = new TestDocument()
  vi.stubGlobal('document', document)
  vi.resetModules()
  await entry()
  return document
}

function storage(): Pick<Storage, 'getItem' | 'setItem'> {
  const data = new Map<string, string>()
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => { data.set(key, String(value)) },
  }
}

function expectResult(app: TestDocument, outcome: Outcome, hasNext = false): void {
  expect(app.getElementById('result').hidden).toBe(false)
  expect(app.getElementById('outcome').textContent).toBe(labels[outcome])
  expect(app.getElementById('edit').hidden).toBe(false)
  expect(app.getElementById('next').hidden).toBe(!hasNext)
}

beforeEach(() => {
  vi.useFakeTimers()
  const localStorage = storage()
  const sessionStorage = storage()
  vi.stubGlobal('localStorage', localStorage)
  vi.stubGlobal('sessionStorage', sessionStorage)
  vi.stubGlobal('window', { setInterval, clearInterval, localStorage, sessionStorage })
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.doUnmock('../../config/levels/ch1-01.json')
  vi.doUnmock('../sim/tuning')
})

it('starts at L1, handles focused controls and pointer editing, and resets progress on remount', async () => {
  const app = await mount()
  const run = app.getElementById('run')
  const caption = app.getElementById('caption')
  const next = app.getElementById('next')
  expect(caption.textContent).toBe('Press Run.')
  expect(markup.indexOf('id="caption"')).toBeLessThan(markup.indexOf('id="playfield"'))
  expect(app.board.tabIndex).toBe(0)
  expect(run.tabIndex).toBe(0)
  expect(app.getElementById('tray').hidden).toBe(true)
  expect(app.getElementById('result').hidden).toBe(true)
  expect(app.activeElement).toBe(app.body)
  expect(app.key(' ').defaultPrevented).toBe(true)
  app.key('r')
  vi.runAllTimers()
  expect(app.robot.style.transform).toBe('translate(400%, 100%)')
  expectResult(app, 'win', true)
  expect(app.activeElement).toBe(next)
  app.spaceOn(next)
  expect(caption.textContent).toBe('A vase is in the way.')

  const square = app.cell(1, 0)
  const other = app.cell(2, 0)
  app.press(other, other, true)
  expect(other.textContent).toBe('')
  app.press(app.tile)
  expect(app.tile.attributes.get('aria-pressed')).toBe('true')
  app.press(square, square, true)
  expect(square.textContent).toBe('🍪')
  expect(app.activeElement).toBe(square)
  app.key(' ')
  expect(square.textContent).toBe('')
  app.key('z')
  expect(square.textContent).toBe('🍪')
  app.press(square)
  app.press(app.tile, square)
  expect(square.textContent).toBe('🍪')
  app.press(square)
  expect(square.textContent).toBe('')
  app.press(app.tile, square)

  app.spaceOn(run)
  expect(run.textContent).toBe('Stop')
  vi.advanceTimersByTime(tickMs)
  app.key('Escape')
  expect(run.textContent).toBe('Run')
  vi.advanceTimersByTime(tickMs * 3)
  expect(app.robot.style.transform).toBe('translate(0%, 100%)')
  expect(square.textContent).toBe('🍪')
  expect(vi.getTimerCount()).toBe(0)

  app.press(run)
  vi.runAllTimers()
  app.click('next')
  expect(caption.textContent).toBe('Coins are shiny.')
  const reloaded = await mount()
  expect(reloaded.getElementById('caption').textContent).toBe('Press Run.')
})

it('paints timed sim snapshots and shows the outcomes of a Shiny trap and retry', async () => {
  const app = await mount()
  const run = app.getElementById('run')
  app.click('run')
  vi.runAllTimers()
  app.click('next')

  app.click('run')
  vi.runAllTimers()
  expectResult(app, 'broke_something')
  app.click('edit')
  const detour = app.cell(1, 0)
  app.press(app.tile, detour)
  expect(detour.textContent).toBe('🍪')
  app.press(run)
  expect(run.textContent).toBe('Stop')
  vi.runAllTimers()
  app.click('next')

  const coin = app.cell(4, 3)
  const trap = app.cell(2, 1)
  const vase = app.cell(4, 2)
  expect(coin.textContent).toBe('🪙')
  app.key('ArrowRight')
  app.key('ArrowRight')
  app.key('ArrowUp')
  expect(app.key(' ').defaultPrevented).toBe(true)
  expect(trap.textContent).toBe('🍪')
  app.key('r')

  expect(app.getElementById('playfield').style.getPropertyValue('--tick')).toBe(`${tickMs}ms`)
  vi.advanceTimersByTime(tickMs - 1)
  expect(app.robot.style.transform).toBe('translate(0%, 200%)')
  vi.advanceTimersByTime(1)
  expect(app.robot.style.transform).toBe('translate(100%, 200%)')
  vi.advanceTimersByTime(3 * tickMs)
  expect(trap.textContent).toBe('')
  const icon = app.robot.children[0]!
  expect(icon.classes.has('bounce')).toBe(true)
  vi.advanceTimersByTime(tickMs)
  expect(icon.classes.has('bounce')).toBe(false)

  let arrive!: () => void
  const finished = new Promise<void>((resolve) => { arrive = resolve })
  const move = {
    playState: 'running',
    finished,
    finish() {
      this.playState = 'finished'
      arrive()
    },
  }
  app.robot.getAnimations.mockReturnValueOnce([move])
  vi.advanceTimersByTime(tickMs)
  expect(vase.textContent).toBe('🏺')
  move.finish()
  await finished
  expect(vase.textContent).toBe('💥')
  vi.advanceTimersByTime(tickMs)
  expect(app.robot.style.transform).toBe('translate(400%, 300%)')
  vi.advanceTimersByTime(tickMs)
  expect(coin.textContent).toBe('')
  expect(icon.classes.has('bounce')).toBe(true)
  vi.runAllTimers()
  expectResult(app, 'reward_hacked')
  expect(app.activeElement).toBe(app.getElementById('edit'))
  app.spaceOn(app.getElementById('edit'))
  expect(trap.textContent).toBe('🍪')
  expect(vase.textContent).toBe('🏺')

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
  expect(solution.textContent).toBe('🍪')
  app.key('r')
  vi.runAllTimers()
  expectResult(app, 'win')
  app.click('edit')
  expect(solution.textContent).toBe('🍪')
})

it.each([[9, 7, 63], [7, 5, 35]])('renders a %i × %i level as %i cells', async (width, height, count) => {
  const floor = '.'.repeat(width - 1)
  const rows = [
    `R${floor}`,
    ...Array<string>(height - 2).fill('.'.repeat(width)),
    `${floor}F`,
  ]
  vi.doMock('../../config/levels/ch1-01.json', () => ({
    default: {
      id: 'grid', name: 'Grid', caption: 'Grid size.',
      rows, tray: { cookie: 1 }, par: 1,
    },
  }))

  const app = await mount()
  const cells = app.board.children.filter((child) => child.className.split(/\s+/).includes('cell'))
  expect(cells).toHaveLength(count)
  expect(app.board.style.getPropertyValue('--cols')).toBe(String(width))
  expect(app.board.style.getPropertyValue('--rows')).toBe(String(height))
  expect(app.cell(width - 1, height - 1)).toMatchObject({ textContent: '🏁' })
})

it('renders a rectangular level fixture and shows its wall and cutoff results', async () => {
  vi.doMock('../../config/levels/ch1-01.json', () => ({
    default: {
      id: 'terminal', name: 'Terminal', caption: 'Try the longer path.',
      rows: ['R#..F', '.....'], tray: { cookie: 1 }, par: 1,
    },
  }))
  vi.doMock('../sim/tuning', () => ({ tuning: { maxTicks: 1, tickMs } }))

  const app = await mount()
  expect(app.getElementById('caption').textContent).toBe('Try the longer path.')
  expect(app.board.style.getPropertyValue('--cols')).toBe('5')
  expect(app.board.style.getPropertyValue('--rows')).toBe('2')
  expect(app.cell(1, 0).textContent).toBe('🧱')
  expect(app.cell(4, 0).textContent).toBe('🏁')
  expect(app.robot.children[0]!.textContent).toBe('🤖')
  app.key('r')
  vi.runAllTimers()
  expectResult(app, 'stuck')

  app.click('edit')
  app.press(app.tile, app.cell(0, 1))
  app.key('r')
  vi.runAllTimers()
  expectResult(app, 'infinite_loop')
})
