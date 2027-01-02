// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * _home/sound.ts: the one sound on the landing page: a key card, the door, and
 * a warm chord as the lights come up.
 *
 * Why: Anthony, 2027-01-02: "in some cases, it might even need a little bit of
 * sound". It plays only after the visitor presses Open my door with the sound
 * left on, so nobody is surprised by it in an office.
 *
 * Never: play by itself, or stop the page when it cannot be played.
 */
'use client'

let file: Promise<ArrayBuffer | null> | null = null

/** Fetched as the card opens, so it is ready when they press. */
export function fetchArrival() {
  file ??= fetch('/media/arrive.m4a')
    .then((r) => (r.ok ? r.arrayBuffer() : null))
    .catch(() => null)
}

/** Call from the press itself: browsers refuse sound at any other time. */
export function playArrival(after: number) {
  if (typeof AudioContext === 'undefined') return
  const out = new AudioContext()
  const from = out.currentTime + after / 1000
  void out.resume()
  void file
    ?.then((data) => data && out.decodeAudioData(data.slice(0)))
    .then((sound) => {
      if (!sound) return
      const play = out.createBufferSource()
      play.buffer = sound
      play.connect(out.destination)
      play.onended = () => void out.close()
      play.start(Math.max(from, out.currentTime))
    })
    .catch(() => {})
}
