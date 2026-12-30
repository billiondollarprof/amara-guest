// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * tv/Qr.tsx: a QR code, drawn by hand as SVG from the uqr library (MIT,
 * Project Nayuki's encoder), so it stays sharp on any TV and needs no
 * picture file or outside service. Squares that touch flow into one another
 * with soft ends, and the three eyes a camera looks for are rounded, each
 * with a bronze heart.
 *
 * Why: Anthony, 2026-12-30: the code should look "like something they took
 * time to do", not like a sticker.
 *
 * Never: put anything private in the address it holds; anyone who points a
 * phone at the screen can read it. Never lighten the ink or the bronze: a
 * camera needs dark on light (scripts/screens/ reads every code back).
 */
import { useMemo } from 'react'
import { encode } from 'uqr'

const INK = '#1f160c'
const BRONZE = '#8a5a10'
// How round a square's free corner is, where 0.5 is a full circle.
const SOFT = 0.42
// The clear edge a camera needs round a code, in squares (the QR standard: 4).
const CLEAR = 4

// 1. The squares outside the eyes, one shape each. A corner is round only
//    when nothing touches it on either side.
function squares(data: boolean[][], size: number): string {
  const on = (x: number, y: number) => data[y]?.[x] === true
  const eye = (x: number, y: number) =>
    (x < 7 && y < 7) || (x >= size - 7 && y < 7) || (x < 7 && y >= size - 7)
  const shapes: string[] = []
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!on(x, y) || eye(x, y)) continue
      const [up, right, down, left] = [on(x, y - 1), on(x + 1, y), on(x, y + 1), on(x - 1, y)]
      const tl = up || left ? 0 : SOFT
      const tr = up || right ? 0 : SOFT
      const br = down || right ? 0 : SOFT
      const bl = down || left ? 0 : SOFT
      shapes.push(
        `M${x + tl} ${y}H${x + 1 - tr}${tr ? `a${tr} ${tr} 0 0 1 ${tr} ${tr}` : ''}` +
          `V${y + 1 - br}${br ? `a${br} ${br} 0 0 1 ${-br} ${br}` : ''}` +
          `H${x + bl}${bl ? `a${bl} ${bl} 0 0 1 ${-bl} ${-bl}` : ''}` +
          `V${y + tl}${tl ? `a${tl} ${tl} 0 0 1 ${tl} ${-tl}` : ''}z`,
      )
    }
  }
  return shapes.join('')
}

export function Qr({ value, label }: { value: string; label: string }) {
  const { size, path } = useMemo(() => {
    const made = encode(value, { ecc: 'M', border: 0 })
    return { size: made.size, path: squares(made.data, made.size) }
  }, [value])
  const eyes = [
    [0, 0],
    [size - 7, 0],
    [0, size - 7],
  ] as const
  return (
    <svg
      viewBox={`${-CLEAR} ${-CLEAR} ${size + 2 * CLEAR} ${size + 2 * CLEAR}`}
      role="img"
      aria-label={label}
      data-qr={value}
    >
      <path d={path} fill={INK} />
      {eyes.map(([x, y]) => (
        <g key={`${x}-${y}`}>
          <rect
            x={x + 0.5}
            y={y + 0.5}
            width="6"
            height="6"
            rx="1.7"
            fill="none"
            stroke={INK}
            strokeWidth="1"
          />
          <rect x={x + 2} y={y + 2} width="3" height="3" rx="0.9" fill={BRONZE} />
        </g>
      ))}
    </svg>
  )
}
