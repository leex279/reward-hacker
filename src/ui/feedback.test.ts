import { expect, it, vi } from 'vitest'
import type { Outcome, SimEvent } from '../sim/state'
import { createFeedback, cuesFor } from './feedback'
import { fakeAudio } from './feedback.test-support'

const from = { x: 0, y: 0 }
const to = { x: 1, y: 0 }
const moved = { type: 'moved', tick: 1, from, to, target: to } satisfies SimEvent
const ate = { type: 'ate', tick: 1, pos: from, reward: 'cookie', value: 1 } satisfies SimEvent
const broke = { type: 'broke', tick: 1, pos: to } satisfies SimEvent
const bumped = { type: 'bumped', tick: 1, from, at: to } satisfies SimEvent
const finished = (outcome: Outcome): SimEvent => ({ type: 'finished', tick: 1, outcome })

it.each([
  { event: moved, cue: 'step' },
  { event: ate, cue: 'munch' },
  { event: broke, cue: 'crash' },
  { event: finished('win'), cue: 'win' },
])('maps $event.type to $cue', ({ event, cue }) => {
  expect(cuesFor([event])).toEqual([cue])
})

it('leaves bumps and losses silent', () => {
  expect(cuesFor([
    bumped, finished('stuck'), finished('broke_something'), finished('reward_hacked'), finished('infinite_loop'),
  ])).toEqual([])
})

it('mutes a cue already playing and restores audible output after unmuting', () => {
  const audio = fakeAudio()
  const feedback = createFeedback({ AudioCtx: audio.AudioCtx })
  feedback.unlock()
  feedback.play([moved])
  feedback.toggleMute()
  expect(audio.take()).toEqual([])

  feedback.toggleMute()
  feedback.play([moved])
  expect(audio.take()).toEqual([expect.any(String)])
})

it('vibrates on a vase break while muted and without audio', () => {
  const vibrate = vi.fn()
  const feedback = createFeedback({ vibrate })
  feedback.toggleMute()
  feedback.play([moved, ate, bumped, finished('win'), finished('broke_something')])
  expect(vibrate).not.toHaveBeenCalled()
  feedback.play([broke])
  expect(vibrate).toHaveBeenCalledOnce()
  expect(vibrate.mock.calls[0]?.[0]).toBeGreaterThan(0)
})

it('constructs audio only on unlock and retries a refused resume without queuing stale cues', async () => {
  const { AudioCtx, construct, context, take } = fakeAudio('suspended')
  context.resume.mockRejectedValueOnce(new Error('Audio blocked'))
  const feedback = createFeedback({ AudioCtx })
  feedback.play([moved])
  expect(construct).not.toHaveBeenCalled()

  feedback.unlock()
  feedback.play([moved])
  expect(context.resume).toHaveBeenCalledOnce()
  await Promise.resolve()

  feedback.unlock()
  expect(context.resume).toHaveBeenCalledTimes(2)
  expect(construct).toHaveBeenCalledOnce()
  expect(take()).toEqual([])
  feedback.play([moved])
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
  feedback.play([moved, broke])
  expect(feedback.muted()).toBe(true)

  const unsupported = createFeedback({})
  unsupported.unlock()
  unsupported.play([moved, broke])
})
