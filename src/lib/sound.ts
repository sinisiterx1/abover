/**
 * Tiny WebAudio sound kit — no asset files, no network, instant.
 * Sounds are generated per interaction and can be switched off in Settings.
 */

let enabled = true
let context: AudioContext | null = null

export function setSoundEnabled(value: boolean) {
  enabled = value
}

type Note = { freq: number; start: number; duration: number; gain?: number; type?: OscillatorType }

const PRESETS: Record<string, Note[]> = {
  tap: [{ freq: 660, start: 0, duration: 0.06, gain: 0.05, type: 'sine' }],
  open: [
    { freq: 520, start: 0, duration: 0.08, gain: 0.045, type: 'sine' },
    { freq: 780, start: 0.045, duration: 0.1, gain: 0.04, type: 'sine' },
  ],
  success: [
    { freq: 523.25, start: 0, duration: 0.11, gain: 0.06, type: 'triangle' },
    { freq: 659.25, start: 0.08, duration: 0.11, gain: 0.055, type: 'triangle' },
    { freq: 783.99, start: 0.16, duration: 0.16, gain: 0.05, type: 'triangle' },
  ],
  message: [
    { freq: 880, start: 0, duration: 0.08, gain: 0.04, type: 'sine' },
    { freq: 1174.66, start: 0.06, duration: 0.1, gain: 0.035, type: 'sine' },
  ],
  join: [
    { freq: 392, start: 0, duration: 0.1, gain: 0.05, type: 'triangle' },
    { freq: 523.25, start: 0.08, duration: 0.1, gain: 0.05, type: 'triangle' },
    { freq: 659.25, start: 0.16, duration: 0.18, gain: 0.045, type: 'triangle' },
  ],
  error: [
    { freq: 220, start: 0, duration: 0.12, gain: 0.05, type: 'sawtooth' },
    { freq: 174, start: 0.09, duration: 0.16, gain: 0.04, type: 'sawtooth' },
  ],
}

export type SoundName = keyof typeof PRESETS

export function playSound(name: SoundName = 'tap') {
  if (!enabled || typeof window === 'undefined') return
  try {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return
    context ??= new Ctor()
    if (context.state === 'suspended') void context.resume()
    const now = context.currentTime
    for (const note of PRESETS[name]) {
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      oscillator.type = note.type ?? 'sine'
      oscillator.frequency.value = note.freq
      const peak = note.gain ?? 0.05
      gain.gain.setValueAtTime(0.0001, now + note.start)
      gain.gain.exponentialRampToValueAtTime(peak, now + note.start + 0.012)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + note.start + note.duration)
      oscillator.connect(gain)
      gain.connect(context.destination)
      oscillator.start(now + note.start)
      oscillator.stop(now + note.start + note.duration + 0.02)
    }
  } catch {
    /* audio is a nice-to-have; never break the app for it */
  }
}
