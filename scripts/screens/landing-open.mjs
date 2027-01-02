// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/landing-open.mjs: open the landing page for its four checks
 * (landing, landing-kinds, landing-night, landing-wide), which run at the same time.
 *
 * Never: put a check in here.
 */
import { chromium, json, serve } from './lib.mjs'

export const site = serve({ headers: true })
export const browser = await chromium.launch()
export const errors = []

export async function open({
  width = 390,
  height = 844,
  country = 'NG',
  path = '/',
  ...more
} = {}) {
  const context = await browser.newContext({ viewport: { width, height }, ...more })
  const page = await context.newPage()
  page.asked = []
  page.on('pageerror', (e) => errors.push(e.message))
  // With the line cut on purpose, the browser's own note about it is expected.
  page.on('console', (m) => m.type() === 'error' && country !== 'down' && errors.push(m.text()))
  page.on('request', (r) => page.asked.push(r.url() + (r.postData() ?? '')))
  await page.route('**/api/country', (route) =>
    country === 'down' ? route.abort() : json(route, { country }),
  )
  await page.goto(`${site.base}${path}`)
  return page
}
export const go = (page, id) =>
  page.evaluate((to) => document.getElementById(to).scrollIntoView({ behavior: 'instant' }), id)
export const onScreen = (page, locator) =>
  locator.evaluate((el) => {
    const box = el.getBoundingClientRect()
    return box.top < innerHeight * 0.7 && box.bottom > 60
  })
