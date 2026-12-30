// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * scripts/screens/scan-code.mjs: read a QR code off a screen the way a phone
 * does. It photographs the code as drawn, makes it small, tilted and a little
 * out of focus, as from a bed or a table, and reads it with jsqr, the reader
 * our own app uses.
 *
 * Why: a code drawn with soft corners and a bronze eye can look lovely and
 * not scan (Anthony's new card, 2026-12-30). The address in the page's code
 * says nothing about the picture.
 *
 * Never: read the code from the page's own data; only from the picture.
 */
import { createRequire } from 'node:module'
const read = createRequire(new URL('../../web/package.json', import.meta.url))('jsqr')

// code: the drawing (a locator). small: how wide the camera sees it, in dots.
export async function scan(code, how) {
  return readPicture(code.page().context().browser(), await photograph(code), how)
}
// Its paper too: a camera needs the light edge round a code.
export const photograph = (code) => code.locator('xpath=..').screenshot()

// Apart from the photograph, for a page whose clock is being measured.
export async function readPicture(browser, picture, { small = 170, tilt = 22, blur = 0.5 } = {}) {
  const page = await browser.newPage()
  try {
    await page.setContent(
      `<body style="margin:0;background:#1a130b;display:grid;place-items:center;height:400px">
       <img width="${small}" src="data:image/png;base64,${picture.toString('base64')}"
         style="filter:blur(${blur}px);transform:perspective(600px) rotateY(${tilt}deg) rotate(4deg)">`,
    )
    await page.locator('img').evaluate((img) => img.decode())
    const seen = await page.screenshot({ clip: { x: 0, y: 0, width: 800, height: 400 } })
    const { data, width, height } = await page.evaluate(
      async (src) => {
        const img = new Image()
        img.src = src
        await img.decode()
        const canvas = document.createElement('canvas')
        canvas.width = img.width
        canvas.height = img.height
        const pen = canvas.getContext('2d')
        pen.drawImage(img, 0, 0)
        const got = pen.getImageData(0, 0, img.width, img.height)
        return { data: Array.from(got.data), width: img.width, height: img.height }
      },
      `data:image/png;base64,${seen.toString('base64')}`,
    )
    return (read.default ?? read)(Uint8ClampedArray.from(data), width, height)?.data ?? null
  } finally {
    await page.close()
  }
}
