import { expect, it, vi } from 'vitest'
import type { Outcome, SimEvent } from '../sim/state'
import { createFeedback, cuesFor } from './feedback'

const from = { x: 0, y: 0 }
const to = { x: 1, y: 0 }
const moved = { type: 'moved', tick: 1, from, to, target: to } satisfies SimEvent
const ate = { type: 'ate', tick: 1, pos: from, reward: 'cookie', value: 1 } satisfies SimEvent
const broke = { type: 'broke', tick: 1, pos: to } satisfies SimEvent
const bumped = { type: 'bumped', tick: 1, from, at: to } satisfies SimEvent
const finished = (outcome: Outcome): SimEvent => ({ type: 'finished', tick: 1, outcome })

function fakeAudio(state: AudioContextState = 'running') {
  const starts = vi.fn()
  const parameter = () => ({
    value: 1,
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
  })
  const connect = vi.fn()
  const gainNode = () => ({ connect, disconnect: vi.fn(), gain: parameter() })
  const output = gainNode()
  const context = {
    state,
    currentTime: 0,
    destination: {},
    createGain: vi.fn(gainNode).mockReturnValueOnce(output),
    createOscillator: () => ({ connect, frequency: parameter(), start: starts, stop: vi.fn() }),
    resume: vi.fn(async () => { context.state = 'running' }),
  }
  const construct = vi.fn(function AudioCtx() { return context })
  return { AudioCtx: construct as unknown as typeof AudioContext, construct, context, output, starts }
}

it('maps tick events in order and leaves bumps and losses silent', () => {
  expect(cuesFor([
    moved, bumped, ate, finished('stuck'), broke, finished('broke_something'),
    finished('reward_hacked'), finished('infinite_loop'), finished('win'),
  ])).toEqual(['step', 'munch', 'crash', 'win'])
})

it('synthesizes each cue and silences active and future sounds when muted', () => {
  const { AudioCtx, output, starts } = fakeAudio()
  const feedback = createFeedback({ AudioCtx })
  const events = [moved, ate, broke, finished('win')]

  feedback.unlock()
  feedback.play(events)
  expect(starts).toHaveBeenCalledTimes(4)
  expect(output.gain.value).toBe(1)

  feedback.toggleMute()
  expect(output.gain.value).toBe(0)
  feedback.play(events)
  expect(starts).toHaveBeenCalledTimes(4)

  feedback.toggleMute()
  expect(output.gain.value).toBe(1)
  feedback.play([moved])
  expect(starts).toHaveBeenCalledTimes(5)
})

it('restores the saved mute setting for a new instance', () => {
  const values = new Map<string, string>()
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value) },
  }
  const feedback = createFeedback({ storage })
  expect(feedback.muted()).toBe(false)
  feedback.toggleMute()

  const restored = createFeedback({ storage })
  expect(restored.muted()).toBe(true)
  restored.toggleMute()
  expect(createFeedback({ storage }).muted()).toBe(false)
})

it('vibrates on a vase break while muted and without audio', () => {
  const vibrate = vi.fn()
  const feedback = createFeedback({ vibrate })
  feedback.toggleMute()
  feedback.play([moved, ate, bumped, finished('win'), finished('broke_something')])
  expect(vibrate).not.toHaveBeenCalled()
  feedback.play([broke])
  expect(vibrate.mock.calls).toEqual([[120]])
})

it('constructs audio only on unlock and retries a refused resume without queuing stale cues', async () => {
  const { AudioCtx, construct, context, starts } = fakeAudio('suspended')
  context.resume.mockRejectedValueOnce(new Error('Audio blocked'))
  const feedback = createFeedback({ AudioCtx })
  feedback.play([moved])
  expect(construct).not.toHaveBeenCalled()

  feedback.unlock()
  feedback.play([moved])
  expect(context.resume).toHaveBeenCalledOnce()
  expect(starts).not.toHaveBeenCalled()
  await Promise.resolve()

  feedback.unlock()
  expect(context.resume).toHaveBeenCalledTimes(2)
  expect(construct).toHaveBeenCalledOnce()
  feedback.play([moved])
  expect(starts).toHaveBeenCalledOnce()
})

it('continues when browser APIs are missing or throw', () => {
  const unavailable = () => { throw new Error('API blocked') }
  const blockedContext = vi.fn(function AudioCtx() { unavailable() }) as unknown as typeof AudioContext
  const feedback = createFeedback({
    AudioCtx: blockedContext,
    storage: { getItem: unavailable, setItem: unavailable },
    vibrate: unavailable,
  })
  expect(feedback.muted()).toBe(false)
  feedback.unlock()
  feedback.toggleMute()
  feedback.play([moved, broke])
  expect(feedback.muted()).toBe(true)

  const unsupported = createFeedback({})
  unsupported.unlock()
  unsupported.play([moved, broke])
})
