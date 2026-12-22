// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * _shell/chime.ts: the two soft notes for a new request, made in the browser
 * (no sound file). A browser keeps quiet until staff have tapped something,
 * so wakeSound runs on every tap and key.
 *
 * Why: PLAN.md section 7: "A request from the TV lands on the dashboard for
 * staff, with a sound." Split from RequestAlert.tsx, 2026-12-22.
 *
 * Never: throw. A device with no sound still shows the banner.
 */
let sound: AudioContext | null = null

export function wakeSound() {
  try {
    sound ??= new AudioContext()
    if (sound.state === 'suspended') void sound.resume()
  } catch {
    sound = null
  }
}

// Two soft notes, rising: noticed across a front desk, never alarming.
export function chime() {
  try {
    if (!sound || sound.state !== 'running') return
    ;[660, 880].forEach((pitch, i) => {
      const start = sound!.currentTime + 0.02 + i * 0.16
      const tone = sound!.createOscillator()
      const volume = sound!.createGain()
      tone.type = 'sine'
      tone.frequency.setValueAtTime(pitch, start)
      volume.gain.setValueAtTime(0, start)
      volume.gain.linearRampToValueAtTime(0.14, start + 0.015)
      volume.gain.exponentialRampToValueAtTime(0.0001, start + 0.5)
      tone.connect(volume).connect(sound!.destination)
      tone.start(start)
      tone.stop(start + 0.55)
    })
  } catch {
    // No sound on this device: the banner still shows.
  }
}
