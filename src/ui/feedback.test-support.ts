import { vi } from 'vitest'
import type { SimEvent } from '../sim/state'
import type { Cue } from './feedback'

const from = { x: 0, y: 0 }
const to = { x: 1, y: 0 }
export const cueEvents = {
  step: { type: 'moved', tick: 1, from, to, target: to },
  munch: { type: 'ate', tick: 1, pos: from, reward: 'cookie', value: 1 },
  crash: { type: 'broke', tick: 1, pos: to },
  win: { type: 'finished', tick: 1, outcome: 'win' },
} satisfies Record<Cue, SimEvent>

class AudioParamDouble {
  value = 1
  readonly values: number[] = []

  setValueAtTime(value: number, time: number): void {
    this.values.push(value)
    if (time === 0) this.value = value
  }
  linearRampToValueAtTime(value: number): void { this.values.push(value) }
  exponentialRampToValueAtTime(value: number): void { this.values.push(value) }
}

class AudioNodeDouble {
  readonly gain = new AudioParamDouble()
  private output?: AudioNodeDouble

  connect(node: AudioNodeDouble): AudioNodeDouble {
    this.output = node
    return node
  }

  disconnect(): void { this.output = undefined }

  reaches(destination: AudioNodeDouble): boolean {
    return this === destination || (this.gain.value > 0 && this.output?.reaches(destination) === true)
  }
}

export function fakeAudio(state: AudioContextState = 'running') {
  const destination = new AudioNodeDouble()
  const sounds: (() => string | undefined)[] = []
  const context = {
    state,
    currentTime: 0,
    destination,
    createGain: () => new AudioNodeDouble(),
    createOscillator() {
      const node = new AudioNodeDouble()
      const frequency = new AudioParamDouble()
      let start = 0
      let end = 0
      const oscillator = Object.assign(node, {
        type: 'sine',
        frequency,
        start(at: number) {
          start = at
          sounds.push(() => node.reaches(destination)
            ? JSON.stringify([oscillator.type, frequency.value, frequency.values, end - start])
            : undefined)
        },
        stop(at: number) { end = at },
      })
      return oscillator
    },
    resume: vi.fn(async () => { context.state = 'running' }),
  }
  const construct = vi.fn(function AudioCtx() { return context })

  return {
    AudioCtx: construct as unknown as typeof AudioContext,
    construct,
    context,
    take(): string[] {
      const pending = sounds.splice(0)
      return context.state === 'running'
        ? pending.map((sound) => sound()).filter((sound) => sound !== undefined)
        : []
    },
  }
}
