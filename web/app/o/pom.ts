// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * o/pom.ts: the soft "pom" as a message leaves and as a reply arrives,
 * made in the browser.
 *
 * Why: Anthony, 2026-12-15: "when the message sends, let there be sound
 * like pom, when the message response comes", so the guest feels the chat.
 * Made from one tone with a quick drop in pitch: no sound file, no licence.
 *
 * Never: play loud, or before the guest has pressed something (browsers
 * block sound until then; it simply stays quiet).
 */

let sound: AudioContext | null = null

// ===== 1. Wake the sound on the guest's first tap ===========================
export function wakeSound(): void {
  try {
    if (!sound) {
      const Context =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!Context) return
      sound = new Context()
    }
    if (sound.state === 'suspended') void sound.resume()
  } catch {
    sound = null
  }
}

// ===== 2. Pom ================================================================
// Sent: a little higher and shorter. Arrived: lower and rounder.
export function pom(kind: 'sent' | 'arrived'): void {
  try {
    if (!sound || sound.state !== 'running') return
    const start = sound.currentTime + 0.01
    const from = kind === 'sent' ? 660 : 520
    const to = kind === 'sent' ? 440 : 330
    const length = kind === 'sent' ? 0.14 : 0.2
    const tone = sound.createOscillator()
    const volume = sound.createGain()
    tone.type = 'sine'
    tone.frequency.setValueAtTime(from, start)
    tone.frequency.exponentialRampToValueAtTime(to, start + length)
    volume.gain.setValueAtTime(0, start)
    volume.gain.linearRampToValueAtTime(0.12, start + 0.012)
    volume.gain.exponentialRampToValueAtTime(0.0001, start + length + 0.08)
    tone.connect(volume).connect(sound.destination)
    tone.start(start)
    tone.stop(start + length + 0.1)
  } catch {
    // Sound is a nicety; the chat works without it.
  }
}
