import { vi } from 'vitest'

class AudioParamDouble {
  value = 1
  readonly values: number[] = []

  setValueAtTime(value: number): void { this.values.push(value) }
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
    const level = this.gain.values.length ? Math.max(...this.gain.values) : this.gain.value
    return this === destination || (level > 0 && this.output?.reaches(destination) === true)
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
