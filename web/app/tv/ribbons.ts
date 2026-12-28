// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * tv/ribbons.ts: ribbons falling across the welcome, drawn on a canvas.
 *
 * Why: Anthony's brief, PLAN.md section 5.3: "ribbons falling". A canvas
 * keeps it smooth on a TV stick, where a few hundred moving elements in the
 * page would stutter.
 *
 * Never: run forever, or run at all when the TV asks for less motion. It
 * stops by itself and returns a stop function for when the welcome closes.
 */

// ===== 1. The colours: gold, champagne and ivory =============================
// Only these, so they belong to the golden light (Anthony, 2026-12-28: "very
// premium"). Green and wine looked like party paper.
const COLOURS = ['#c9983c', '#e2b75a', '#f0d98c', '#fff3c9', '#fffaf0']

type Ribbon = {
  x: number
  y: number
  length: number
  width: number
  fall: number
  sway: number
  phase: number
  turn: number
  colour: string
}

// ===== 2. Start them =========================================================
// count: how many ribbons. seconds: how long new ribbons keep coming; those
// already falling finish their fall, then it stops.
export function startRibbons(
  canvas: HTMLCanvasElement,
  count: number,
  seconds: number,
): () => void {
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const pen = canvas.getContext('2d')
  if (reduce || !pen) return () => {}

  const scale = window.devicePixelRatio || 1
  const fit = () => {
    canvas.width = canvas.clientWidth * scale
    canvas.height = canvas.clientHeight * scale
  }
  fit()
  window.addEventListener('resize', fit)

  // Sizes follow the screen, so a 4K TV and a laptop look the same.
  const unit = () => canvas.height / 100
  const ribbon = (startAbove: boolean): Ribbon => ({
    x: Math.random() * canvas.width,
    // The first ribbons start spread from above the screen to a fifth of the
    // way down, so the welcome opens with ribbons already falling.
    y: startAbove ? (Math.random() * 0.8 - 0.6) * canvas.height : Math.random() * -20 * unit(),
    length: (2.4 + Math.random() * 2.6) * unit(),
    width: (0.35 + Math.random() * 0.3) * unit(),
    fall: (0.12 + Math.random() * 0.14) * unit(),
    sway: (0.4 + Math.random() * 0.9) * unit(),
    phase: Math.random() * Math.PI * 2,
    turn: 0.01 + Math.random() * 0.03,
    colour: COLOURS[Math.floor(Math.random() * COLOURS.length)] ?? '#c9a84c',
  })
  const ribbons = Array.from({ length: count }, () => ribbon(true))
  const until = performance.now() + seconds * 1000
  let frame = 0

  // ===== 3. One frame ========================================================
  const draw = (now: number) => {
    pen.clearRect(0, 0, canvas.width, canvas.height)
    let falling = 0
    for (const r of ribbons) {
      r.y += r.fall
      r.phase += r.turn
      if (r.y > canvas.height + r.length) {
        if (now < until) Object.assign(r, ribbon(false))
        else continue
      }
      falling++
      // A ribbon is a thin strip that twists: its width follows a sine, so
      // it looks like it turns over as it falls.
      const x = r.x + Math.sin(r.phase) * r.sway
      pen.save()
      pen.translate(x, r.y)
      pen.rotate(Math.sin(r.phase * 0.7) * 0.9)
      pen.fillStyle = r.colour
      pen.globalAlpha = 0.85
      const w = r.width * Math.max(0.15, Math.abs(Math.cos(r.phase)))
      pen.fillRect(-w / 2, -r.length / 2, w, r.length)
      pen.restore()
    }
    if (falling > 0) frame = requestAnimationFrame(draw)
  }
  frame = requestAnimationFrame(draw)

  return () => {
    cancelAnimationFrame(frame)
    window.removeEventListener('resize', fit)
    pen.clearRect(0, 0, canvas.width, canvas.height)
  }
}
