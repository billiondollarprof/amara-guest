// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * tv/Qr.tsx: a QR code, drawn as SVG squares from the uqr library (MIT,
 * Project Nayuki's encoder), so it stays sharp on any TV and needs no
 * picture file or outside service.
 *
 * Why: the thank-you asks the room to scan it with a phone camera.
 *
 * Never: put anything private in the address it holds; anyone who points a
 * phone at the screen can read it.
 */
import { encode } from 'uqr'

export function Qr({ value, label }: { value: string; label: string }) {
  const { size, data } = encode(value, { ecc: 'M', border: 0 })
  const squares: string[] = []
  data.forEach((row, y) =>
    row.forEach((on, x) => {
      if (on) squares.push(`M${x} ${y}h1v1h-1z`)
    }),
  )
  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={label}
      data-qr={value}
      shapeRendering="crispEdges"
    >
      <path d={squares.join('')} fill="#1b1611" />
    </svg>
  )
}
