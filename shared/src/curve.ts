// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * curve.ts: the maths behind the arrivals chart on Home: a smooth line
 * through the points that never swings above the highest point or below
 * nought, and the top of the scale at a round number.
 *
 * Why: a plain curve (Catmull-Rom) overshoots, so a quiet day between two
 * busy ones would dip below nought, which no count can do. A monotone
 * curve (Fritsch and Carlson's method, as charting libraries use) bends
 * only where the numbers do.
 *
 * Never: draw a point that is not in the data.
 */

export type Point = readonly [x: number, y: number]

const f = (n: number) => (Math.round(n * 10) / 10).toString()

// 1. A smooth SVG path through the points, left to right.
export function smoothPath(points: readonly Point[]): string {
  if (points.length === 0) return ''
  if (points.length === 1) return `M${f(points[0]![0])} ${f(points[0]![1])}`
  const n = points.length
  const dx: number[] = []
  const slope: number[] = []
  for (let i = 0; i < n - 1; i++) {
    dx.push(points[i + 1]![0] - points[i]![0])
    slope.push((points[i + 1]![1] - points[i]![1]) / (dx[i] || 1))
  }
  // The slope at each point: nought at a peak or a valley, so the curve
  // stays flat there instead of overshooting.
  const tangent: number[] = [slope[0]!]
  for (let i = 1; i < n - 1; i++) {
    const a = slope[i - 1]!
    const b = slope[i]!
    tangent.push(
      a * b <= 0
        ? 0
        : (3 * (dx[i - 1]! + dx[i]!)) /
            ((2 * dx[i]! + dx[i - 1]!) / a + (dx[i]! + 2 * dx[i - 1]!) / b),
    )
  }
  tangent.push(slope[n - 2]!)
  let d = `M${f(points[0]![0])} ${f(points[0]![1])}`
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = points[i]!
    const [x1, y1] = points[i + 1]!
    const third = dx[i]! / 3
    d += `C${f(x0 + third)} ${f(y0 + tangent[i]! * third)} ${f(x1 - third)} ${f(y1 - tangent[i + 1]! * third)} ${f(x1)} ${f(y1)}`
  }
  return d
}

// 2. The top of the scale: twice a round step, so the middle line is a
//    whole number too, and as close above the highest point as a round
//    number allows (a busiest day of 6 tops out at 6, not 10). Never below 2.
const STEPS = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]

export function niceTop(highest: number): number {
  const half = Math.max(1, Math.ceil(highest / 2))
  const power = 10 ** Math.floor(Math.log10(half))
  const step = STEPS.map((m) => m * power).find((s) => s >= half && Number.isInteger(s)) ?? half
  return step * 2
}
