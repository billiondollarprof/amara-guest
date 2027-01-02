// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * shared/sharpen.ts: a light sharpening for a picture that was made smaller.
 * Each dot is moved a little away from the average of the 9 around it, so an
 * edge that shrinking softened is crisp again (an unsharp mask).
 *
 * Why: Anthony, 2026-12-30: a picture should look clear and clean although
 * its file is small. No AI and no outside service: a sum on the phone.
 *
 * Never: touch a flat area (a wall, a sky), where a small difference is only
 * grain and sharpening would make it dirty; change a colour, because every
 * dot's red, green and blue move by the same amount.
 */

// How strong, and the difference in brightness (0 to 255) that counts as an edge.
export const STRONG = 0.5
export const LIGHT = 0.25
const EDGE = 3
// The most any dot may move, so no bright line appears around dark things.
const MOST = 24

// data: red, green, blue, see-through for each dot, row by row. Changed in place.
export function sharpen(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  amount: number,
): void {
  if (width < 3 || height < 3) return
  const bright = new Float32Array(width * height)
  for (let i = 0, p = 0; i < bright.length; i++, p += 4)
    bright[i] = 0.299 * data[p]! + 0.587 * data[p + 1]! + 0.114 * data[p + 2]!
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x
      const above = i - width
      const below = i + width
      const around =
        (bright[above - 1]! +
          bright[above]! +
          bright[above + 1]! +
          bright[i - 1]! +
          bright[i]! +
          bright[i + 1]! +
          bright[below - 1]! +
          bright[below]! +
          bright[below + 1]!) /
        9
      const gap = bright[i]! - around
      const size = Math.abs(gap)
      if (size < EDGE) continue
      // From nothing at the edge's start, so there is no step in the picture.
      const move = Math.sign(gap) * Math.min(MOST, (size - EDGE) * amount * 2)
      const p = i * 4
      data[p] = data[p]! + move
      data[p + 1] = data[p + 1]! + move
      data[p + 2] = data[p + 2]! + move
    }
  }
}
