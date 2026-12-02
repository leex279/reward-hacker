import { expect, it } from 'vitest'
import type { SimEvent } from '../sim/state'
import { createFeedback } from './feedback'
import { cueEvents } from './feedback.test-support'

const sampleRate = 48_000
const quantum = 128

function offlineCue(event: SimEvent) {
  const context = new OfflineAudioContext(1, sampleRate, sampleRate)
  // Present a ready context while delegating the clock and audio graph to Chromium.
  const AudioCtx = class {
    readonly state = 'running'
    readonly destination = context.destination
    get currentTime(): number { return context.currentTime }
    createGain(): GainNode { return context.createGain() }
    createOscillator(): OscillatorNode { return context.createOscillator() }
  }
  const feedback = createFeedback({ AudioCtx: AudioCtx as unknown as typeof AudioContext })
  feedback.unlock()
  feedback.play([event])
  return { context, feedback }
}

function signal(sample: number): boolean {
  return Number.isFinite(sample) && sample !== 0
}

it.each(Object.entries(cueEvents))('renders a nonzero %s cue', async (_cue, event) => {
  const { context } = offlineCue(event)
  const samples = (await context.startRendering()).getChannelData(0)
  expect(samples.some(signal)).toBe(true)
})

it('cuts off a playing cue at mute and renders fresh audio after unmute', async () => {
  const { win } = cueEvents
  const reference = (await offlineCue(win).context.startRendering()).getChannelData(0)
  const firstSignal = reference.findIndex(signal)
  expect(firstSignal).toBeGreaterThanOrEqual(0)
  const nextBlock = Math.floor(firstSignal / quantum) + 1

  const { context, feedback } = offlineCue(win)
  const muted = context.suspend(nextBlock * quantum / sampleRate)
  const unmuted = context.suspend((nextBlock + 1) * quantum / sampleRate)
  const rendered = context.startRendering()

  await muted
  const muteFrame = Math.round(context.currentTime * sampleRate)
  feedback.toggleMute()
  await context.resume()

  await unmuted
  const unmuteFrame = Math.round(context.currentTime * sampleRate)
  feedback.toggleMute()
  feedback.play([win])
  await context.resume()

  const samples = (await rendered).getChannelData(0)
  expect(samples.subarray(0, muteFrame).some(signal)).toBe(true)
  expect(reference.subarray(muteFrame, unmuteFrame).some(signal)).toBe(true)
  expect(samples.subarray(muteFrame, unmuteFrame).every((sample) => sample === 0)).toBe(true)
  expect(samples.subarray(unmuteFrame).some(signal)).toBe(true)
})
