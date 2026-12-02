import type { SimEvent } from '../sim/state'

export type Cue = 'step' | 'munch' | 'crash' | 'win'

export function cuesFor(events: readonly SimEvent[]): Cue[] {
  const cues: Cue[] = []
  for (const event of events) {
    switch (event.type) {
      case 'moved':
        cues.push('step')
        break
      case 'ate':
        cues.push('munch')
        break
      case 'broke':
        cues.push('crash')
        break
      case 'finished':
        if (event.outcome === 'win') cues.push('win')
        break
    }
  }
  return cues
}

type Sound = {
  wave: OscillatorType
  volume: number
  notes: readonly [frequency: number, duration: number][]
  sweepTo?: number
}

const sounds: Record<Cue, Sound> = {
  step: { wave: 'square', volume: 0.025, notes: [[220, 0.04]] },
  munch: { wave: 'sine', volume: 0.12, notes: [[440, 0.035], [660, 0.045]] },
  crash: { wave: 'sawtooth', volume: 0.15, notes: [[175, 0.25]], sweepTo: 45 },
  win: { wave: 'triangle', volume: 0.12, notes: [[523, 0.1], [659, 0.1], [784, 0.2]] },
}

function synthesize(context: AudioContext, output: GainNode, cue: Cue): void {
  const { wave, volume, notes, sweepTo } = sounds[cue]
  const oscillator = context.createOscillator()
  const envelope = context.createGain()
  oscillator.type = wave
  oscillator.connect(envelope)
  envelope.connect(output)

  const start = context.currentTime
  let end = start
  envelope.gain.setValueAtTime(0.0001, start)
  for (const [frequency, duration] of notes) {
    oscillator.frequency.setValueAtTime(frequency, end)
    envelope.gain.linearRampToValueAtTime(volume, end + 0.004)
    end += duration
    envelope.gain.exponentialRampToValueAtTime(0.0001, end)
  }
  if (sweepTo !== undefined) oscillator.frequency.exponentialRampToValueAtTime(sweepTo, end)
  oscillator.onended = () => envelope.disconnect()
  oscillator.start(start)
  oscillator.stop(end)
}

type FeedbackDeps = {
  storage?: Pick<Storage, 'getItem' | 'setItem'>
  AudioCtx?: typeof AudioContext
  vibrate?: (duration: number) => void
}

const MUTE_KEY = 'reward-hacker:muted'

function tryBrowser<T>(use: () => T): T | undefined {
  try {
    return use()
  } catch {
    // Browser policy can block access even when the API exists.
    return undefined
  }
}

function browserDeps(): FeedbackDeps {
  const browser = globalThis as typeof globalThis & { webkitAudioContext?: typeof AudioContext }
  return {
    storage: tryBrowser(() => browser.localStorage),
    AudioCtx: tryBrowser(() => browser.AudioContext ?? browser.webkitAudioContext),
    vibrate: tryBrowser(() => browser.navigator?.vibrate?.bind(browser.navigator)),
  }
}

export function createFeedback({ storage, AudioCtx, vibrate }: FeedbackDeps = browserDeps()) {
  let muted = tryBrowser(() => storage?.getItem(MUTE_KEY)) === '1'
  let audio: { context: AudioContext; output: GainNode } | undefined

  return {
    muted: () => muted,
    toggleMute(): void {
      muted = !muted
      tryBrowser(() => storage?.setItem(MUTE_KEY, muted ? '1' : '0'))
      tryBrowser(() => {
        if (audio !== undefined) audio.output.gain.value = muted ? 0 : 1
      })
    },
    unlock(): void {
      tryBrowser(() => {
        if (audio === undefined && AudioCtx !== undefined) {
          const context = new AudioCtx()
          const output = context.createGain()
          output.gain.value = muted ? 0 : 1
          output.connect(context.destination)
          audio = { context, output }
        }
        if (audio !== undefined && audio.context.state !== 'running') {
          void audio.context.resume().catch(() => {})
        }
      })
    },
    play(events: readonly SimEvent[]): void {
      for (const cue of cuesFor(events)) {
        if (cue === 'crash') tryBrowser(() => vibrate?.(120))
        tryBrowser(() => {
          if (!muted && audio?.context.state === 'running') synthesize(audio.context, audio.output, cue)
        })
      }
    },
  }
}
