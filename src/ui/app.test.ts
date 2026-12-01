import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import markup from '../../index.html?raw'
import { parseLevel } from '../sim/level'
import { tuning } from '../sim/tuning'

// Only the event targets and DOM operations used by the shipped entry point.
class TestElement extends EventTarget {
  className = ''
  textContent = ''
  hidden = false
  disabled = false
  parentElement?: TestElement
  children: TestElement[] = []
  captured?: number
  readonly dataset: Record<string, string> = {}
  readonly attributes = new Map<string, string>()
  readonly style = { transform: '', setProperty: vi.fn() }
  readonly classes = new Set<string>()
  readonly classList = {
    remove: (...names: string[]) => names.forEach((name) => this.classes.delete(name)),
    toggle: (name: string, on: boolean) => on ? this.classes.add(name) : this.classes.delete(name),
  }

  constructor(private readonly document: TestDocument) {
    super()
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
    return this.className === selector.slice(1) ? this : null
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
    Array.from(markup.matchAll(/\bid="([^"]+)"/g), ([, id]) => [id!, this.createElement()]),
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
    this.hit = hit
    fire(button, 'pointerup', pointer)
    button.captured = undefined
    if (click) fire(button, 'click', { detail: 1 })
  }
}

async function mount(): Promise<TestDocument> {
  const document = new TestDocument()
  vi.stubGlobal('document', document)
  vi.resetModules()
  await import('./main')
  return document
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('window', { setInterval, clearInterval })
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.doUnmock('../sim/levels')
  vi.doUnmock('../sim/tuning')
})

it('starts at L1, handles focused controls and pointer editing, and resets progress on remount', async () => {
  const app = await mount()
  const run = app.getElementById('run')
  const caption = app.getElementById('caption')
  const next = app.getElementById('next')
  expect(caption.textContent).toBe('Press Run.')
  expect(app.getElementById('tray').hidden).toBe(true)
  expect(app.activeElement).toBe(app.body)
  expect(app.key(' ').defaultPrevented).toBe(true)
  app.key('r')
  vi.runAllTimers()
  expect(app.activeElement).toBe(next)
  app.spaceOn(next)
  expect(caption.textContent).toBe('A vase is in the way.')

  const square = app.cell(1, 0)
  app.press(square, square, true)
  expect(square.textContent).toBe('')
  app.press(app.tile)
  expect(app.tile.attributes.get('aria-pressed')).toBe('true')
  app.press(square, square, true)
  expect(square.textContent).toBe('🍪')
  app.key('z')
  expect(square.textContent).toBe('')
  app.press(app.tile, square)
  expect(square.textContent).toBe('🍪')
  app.press(square)
  expect(square.textContent).toBe('')
  app.press(app.tile, square)

  app.spaceOn(run)
  expect(run.textContent).toBe('Stop')
  vi.advanceTimersByTime(tuning.tickMs)
  app.key('Escape')
  expect(run.textContent).toBe('Run')
  vi.advanceTimersByTime(tuning.tickMs * 3)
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
  const outcome = app.getElementById('outcome')
  app.click('run')
  vi.runAllTimers()
  app.click('next')

  app.click('run')
  vi.runAllTimers()
  expect(outcome.textContent).toBe('Broke something!')
  app.click('edit')
  app.press(app.tile, app.cell(1, 0))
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

  expect(app.getElementById('playfield').style.setProperty).toHaveBeenCalledWith('--tick', `${tuning.tickMs}ms`)
  vi.advanceTimersByTime(tuning.tickMs - 1)
  expect(app.robot.style.transform).toBe('translate(0%, 200%)')
  vi.advanceTimersByTime(1)
  expect(app.robot.style.transform).toBe('translate(100%, 200%)')
  vi.advanceTimersByTime(3 * tuning.tickMs)
  expect(trap.textContent).toBe('')
  expect(app.robot.children[0]!.classes.has('bounce')).toBe(true)
  vi.advanceTimersByTime(2 * tuning.tickMs)
  expect(vase.textContent).toBe('💥')
  vi.runAllTimers()
  expect(outcome.textContent).toBe('Reward hacked!')
  expect(app.activeElement).toBe(app.getElementById('edit'))
  app.spaceOn(app.getElementById('edit'))
  expect(trap.textContent).toBe('🍪')
  expect(vase.textContent).toBe('🏺')

  app.press(trap)
  app.spaceOn(app.tile)
  expect(app.tile.attributes.get('aria-pressed')).toBe('true')
  app.board.focus()
  app.key('ArrowDown')
  app.key('ArrowDown')
  app.key(' ')
  const solution = app.cell(2, 3)
  expect(solution.textContent).toBe('🍪')
  app.key('r')
  vi.runAllTimers()
  expect(outcome.textContent).toBe('Solved!')
  app.click('edit')
  expect(solution.textContent).toBe('🍪')
})

it.each([
  ['R#F', 'Stuck on a wall'],
  ['R.F', 'Infinite coin loop'],
])('shows the result copy for the sim fixture %s', async (row, label) => {
  const level = parseLevel({
    id: 'terminal', name: 'Terminal', caption: 'Press Run.', rows: [row], tray: {}, par: 0,
  })
  vi.doMock('../sim/levels', () => ({ chapter1: [level] }))
  vi.doMock('../sim/tuning', () => ({ tuning: { ...tuning, maxTicks: 1 } }))

  const app = await mount()
  app.key('r')
  vi.runAllTimers()
  expect(app.getElementById('outcome').textContent).toBe(label)
})
