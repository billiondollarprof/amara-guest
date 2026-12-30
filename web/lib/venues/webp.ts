// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/venues/webp.ts: a picture on a canvas, as WebP, on every phone.
 *
 * Why: Anthony, 2026-12-30: pictures become WebP by themselves. Chrome makes
 * WebP; Safari, so every iPhone, does not (MDN browser-compat-data,
 * HTMLCanvasElement.toBlob, read 2026-12-30). There, /webp/ on our
 * own address does it (scripts/copy-webp.mjs puts it there at each build): the encoder of @jsquash/webp 1.5.0 (Apache-2.0, unchanged), the same
 * one compiled to run in a page. It is fetched only when needed, and straight
 * from our own address: put through our build, it never finished starting.
 *
 * Never: refuse a picture because the converter would not load. JPEG is the
 * way out, as before.
 */
const QUALITY = 0.85

type Encoder = {
  encode: (pixels: Uint8ClampedArray, w: number, h: number, how: object) => Uint8Array | null
}
// The encoder's own settings (libwebp's defaults, with our quality).
const HOW = {
  quality: QUALITY * 100,
  target_size: 0,
  target_PSNR: 0,
  method: 4,
  sns_strength: 50,
  filter_strength: 60,
  filter_sharpness: 0,
  filter_type: 1,
  partitions: 0,
  segments: 4,
  pass: 1,
  show_compressed: 0,
  preprocessing: 0,
  autofilter: 0,
  partition_limit: 0,
  alpha_compression: 1,
  alpha_filtering: 1,
  alpha_quality: 100,
  lossless: 0,
  exact: 0,
  image_hint: 0,
  emulate_jpeg_size: 0,
  thread_level: 0,
  low_memory: 0,
  near_lossless: 100,
  use_delta_palette: 0,
  // Keeps coloured edges crisp (red letters on white).
  use_sharp_yuv: 1,
}

let encoder: Promise<Encoder> | null = null
async function start(): Promise<Encoder> {
  const address = '/webp/webp_enc.js'
  const { default: make } = await import(
    /* turbopackIgnore: true */ /* webpackIgnore: true */ address
  )
  return make({ noInitialRun: true })
}

export async function toWebp(canvas: HTMLCanvasElement): Promise<Blob | null> {
  const make = (type: string) =>
    new Promise<Blob | null>((done) => canvas.toBlob(done, type, QUALITY))
  // A browser that cannot make WebP hands back a PNG.
  const own = await make('image/webp')
  if (own?.type === 'image/webp') return own
  try {
    const { data, width, height } = canvas
      .getContext('2d')!
      .getImageData(0, 0, canvas.width, canvas.height)
    encoder ??= start()
    // A slow network must not hold the picture up.
    const late = new Promise<null>((done) => setTimeout(() => done(null), 15_000))
    const bytes = (await Promise.race([encoder, late]))?.encode(data, width, height, HOW)
    if (bytes) return new Blob([new Uint8Array(bytes)], { type: 'image/webp' })
  } catch {
    encoder = null
  }
  return make('image/jpeg')
}
