// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * tv/chime.ts: the soft sound as the welcome opens, made in the browser.
 *
 * Why: PLAN.md section 5.3 asks for "a soft sound". Making it from a few
 * bell tones needs no sound file and no licence. The spoken welcome
 * (PLAN.md section 13, ElevenLabs) comes later and replaces it.
 *
 * Never: play loud, or repeat. A plain browser may block sound until a
 * button is pressed; then it simply stays quiet. Inside the TV app it plays.
 */

// ===== 1. The notes ==========================================================
// A rising major chord, like a hotel bell. A Gold List guest hears one more
// note at the top, a small celebration.
const NOTES = [523.25, 659.25, 783.99]
const HIGH = 1046.5

// ===== 2. Play it ============================================================
export function playChime(celebrate: boolean): void {
  try {
    const Context =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Context) return
    const sound = new Context()
    const notes = celebrate ? [...NOTES, HIGH] : NOTES
    notes.forEach((pitch, i) => {
      const start = sound.currentTime + 0.05 + i * 0.22
      const tone = sound.createOscillator()
      const volume = sound.createGain()
      tone.type = 'sine'
      tone.frequency.value = pitch
      // Quick soft start, then a long fade, like a struck bell.
      volume.gain.setValueAtTime(0, start)
      volume.gain.linearRampToValueAtTime(0.08, start + 0.02)
      volume.gain.exponentialRampToValueAtTime(0.0001, start + 2.4)
      tone.connect(volume).connect(sound.destination)
      tone.start(start)
      tone.stop(start + 2.5)
    })
    // Let the device's sound go once the last note has faded.
    setTimeout(() => void sound.close().catch(() => {}), 4000)
  } catch {
    // No sound is better than a broken welcome.
  }
}
