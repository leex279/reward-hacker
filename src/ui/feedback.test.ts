import { expect, it, vi } from 'vitest'
import type { Outcome, SimEvent } from '../sim/state'
import { createFeedback, cuesFor } from './feedback'
import { cueEvents, fakeAudio } from './feedback.test-support'

const { step, munch, crash, win } = cueEvents
const { from, to } = step
const bumped = { type: 'bumped', tick: 1, from, at: to, target: { x: 2, y: 0 } } satisfies SimEvent
const finished = (outcome: Outcome): SimEvent => ({ type: 'finished', tick: 1, outcome })

it.each(Object.entries(cueEvents))('maps the event for %s', (cue, event) => {
  expect(cuesFor([event])).toEqual([cue])
})

it('leaves bumps and losses silent', () => {
  expect(cuesFor([
    bumped, finished('stuck'), finished('broke_something'), finished('reward_hacked'), finished('infinite_loop'),
  ])).toEqual([])
})

it('vibrates on a vase break while muted and without audio', () => {
  const vibrate = vi.fn()
  const feedback = createFeedback({ vibrate })
  feedback.toggleMute()
  feedback.play([step, munch, bumped, win, finished('broke_something')])
  expect(vibrate).not.toHaveBeenCalled()
  feedback.play([crash])
  expect(vibrate).toHaveBeenCalledOnce()
  expect(vibrate.mock.calls[0]?.[0]).toBeGreaterThan(0)
})

it('constructs audio only on unlock and retries a refused resume without queuing stale cues', async () => {
  const { AudioCtx, construct, context, take } = fakeAudio('suspended')
  context.resume.mockRejectedValueOnce(new Error('Audio blocked'))
  const feedback = createFeedback({ AudioCtx })
  feedback.play([step])
  expect(construct).not.toHaveBeenCalled()

  feedback.unlock()
  feedback.play([step])
  expect(context.resume).toHaveBeenCalledOnce()
  await Promise.resolve()

  feedback.unlock()
  expect(context.resume).toHaveBeenCalledTimes(2)
  expect(construct).toHaveBeenCalledOnce()
  expect(take()).toEqual([])
  feedback.play([step])
  expect(take()).toEqual([expect.any(String)])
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
  feedback.play([step, crash])
  expect(feedback.muted()).toBe(true)

  const unsupported = createFeedback({})
  unsupported.unlock()
  unsupported.play([step, crash])
})
