import { expect, it, onTestFinished, vi } from 'vitest'
import html from '../../index.html?raw'
import { tuning } from '../sim/tuning'

it('switches L1 playback between 1× and 2× without restarting the run', async () => {
  const app = new DOMParser().parseFromString(html, 'text/html').getElementById('app')!
  document.body.append(app)
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  onTestFinished(() => {
    vi.useRealTimers()
    app.remove()
  })
  await import('./main')

  const playfield = app.querySelector<HTMLElement>('#playfield')!
  const run = app.querySelector<HTMLButtonElement>('#run')!
  const speed = app.querySelector<HTMLButtonElement>('#speed')!
  const robot = playfield.querySelector<HTMLElement>('.robot')!
  const result = app.querySelector<HTMLElement>('#result')!
  const base = tuning.tickMs
  const fast = base / 2
  const advance = (ms: number) => vi.advanceTimersByTime(ms)
  const expectSpeed = (label: string, duration: number, pressed: boolean) => {
    expect(speed.textContent).toBe(label)
    expect(speed.getAttribute('aria-label')).toBe(`Speed ${label}`)
    expect(speed.getAttribute('aria-pressed')).toBe(String(pressed))
    expect(playfield.style.getPropertyValue('--tick')).toBe(`${duration}ms`)
  }

  expect(base).toBeGreaterThanOrEqual(350)
  expect(base).toBeLessThanOrEqual(450)
  expectSpeed('1×', base, false)
  run.click()
  advance(base - 1)
  expect(robot.style.transform).toBe('translate(0%, 100%)')
  advance(1)
  expect(robot.style.transform).toBe('translate(100%, 100%)')

  const elapsedBeforeToggle = 50
  advance(elapsedBeforeToggle)
  speed.focus()
  speed.click()
  expectSpeed('2×', fast, true)
  expect(document.activeElement).toBe(speed)
  advance(base - elapsedBeforeToggle - 1)
  expect(robot.style.transform).toBe('translate(100%, 100%)')
  advance(1)
  expect(robot.style.transform).toBe('translate(200%, 100%)')
  advance(fast - 1)
  expect(robot.style.transform).toBe('translate(200%, 100%)')
  advance(1)
  expect(robot.style.transform).toBe('translate(300%, 100%)')

  speed.dispatchEvent(new KeyboardEvent('keydown', { key: 's', bubbles: true }))
  expectSpeed('1×', base, false)
  advance(fast)
  expect(robot.style.transform).toBe('translate(400%, 100%)')
  advance(base - 1)
  expect(result.hidden).toBe(true)
  advance(1)
  expect(result.hidden).toBe(false)
})
