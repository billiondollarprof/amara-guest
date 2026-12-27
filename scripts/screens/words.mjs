// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/words.mjs: finds words too faint to read, in the light look and the
 * night look (web/app/looks.css).
 *
 * Why: Anthony, of Rhema's dark look, 2026-11-16: "nothing becomes illegible or
 * too faint". The measuring is Rhema's scripts/contrast-audit.cjs, made
 * stricter: 4.5 to 1 for words, 3 to 1 for big ones, and gradients are
 * measured at every colour in them, where Rhema's lets them off.
 *
 * Two ways it runs:
 *   - night.mjs opens every screen in list.mjs in both looks.
 *   - LOOK=dark node scripts/screens/team.mjs runs any other check in that
 *     look, and measures every screen and window it passes through.
 *
 * Words on a photo are let off: a photo cannot be measured this way. Look at
 * those by eye. A button that cannot be pressed now is faint on purpose.
 *
 * Never: lower the limits to get green. Fix the colour in looks.css.
 */

export const LOOK_KEY = 'amara-guest-look'

// ===== 1. Runs in the page: each faint run of words, as one plain line =======
export function faintWords() {
  const parse = (value) => {
    const n = (value.match(/[\d.]+/g) || []).map(Number)
    return [n[0] ?? 0, n[1] ?? 0, n[2] ?? 0, n.length > 3 ? n[3] : 1]
  }
  const over = (top, base) => top.slice(0, 3).map((c, i) => c * top[3] + base[i] * (1 - top[3]))
  const light = (rgb) => {
    const [r, g, b] = rgb.map((c) => {
      const s = c / 255
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const ratio = (a, b) => {
    const [x, y] = [light(a), light(b)]
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
  }
  // Every colour that may be behind an element: a gradient gives each of its
  // colours. Nothing to say (null) when a photo is behind it.
  const behind = (el) => {
    const layers = []
    for (let node = el; node; node = node.parentElement) {
      const style = getComputedStyle(node)
      if (style.backgroundImage.includes('url(') && !node.matches('select, input')) return null
      // A gradient with a size of its own is a thin gold line, not a ground.
      if (style.backgroundImage.includes('gradient') && style.backgroundSize.startsWith('auto')) {
        // The first gradient written is the one on top.
        const each = style.backgroundImage.split(/,\s*(?=(?:linear|radial)-gradient)/)
        const stops = each.map((one) => (one.match(/rgba?\([^)]*\)/g) || []).map(parse))
        const solid = stops.findIndex((colours) => colours.every((c) => c[3] >= 1))
        layers.push(...(solid < 0 ? stops : stops.slice(0, solid + 1)))
        if (solid >= 0) break
      }
      const flat = parse(style.backgroundColor)
      if (flat[3] > 0) layers.push([flat])
      if (flat[3] >= 1) break
      if (style.position === 'fixed' && node.querySelector('img, video')) return null
    }
    let bases = [[255, 255, 255]]
    for (const layer of layers.reverse())
      bases = bases.flatMap((base) => layer.map((colour) => over(colour, base)))
    return bases
  }
  const found = new Set()
  const measure = (el, words, colour) => {
    const box = el.getBoundingClientRect()
    if (box.width < 2 || box.height < 2) return
    // Home's four coloured buttons: home.mjs measures the words where they sit.
    if (el.closest('[class*="tone"]')) return
    if (el.closest('button:disabled, [aria-disabled="true"], svg, [aria-hidden="true"]')) return
    let seen = 1
    for (let node = el; node; node = node.parentElement) {
      const style = getComputedStyle(node)
      if (style.visibility === 'hidden') return
      seen *= Number(style.opacity)
    }
    // Fading in or out: measured on the next look.
    if (seen === 0 || document.getAnimations().some((a) => a.effect?.target?.contains?.(el))) return
    const grounds = behind(el)
    if (!grounds) return
    const ink = parse(colour)
    ink[3] *= seen
    const style = getComputedStyle(el)
    const size = parseFloat(style.fontSize)
    const big = size >= 24 || (size >= 18.6 && Number(style.fontWeight) >= 600)
    const worst = Math.min(...grounds.map((g) => ratio(over(ink, g), g)))
    if (worst < (big ? 3 : 4.5))
      found.add(
        `"${words.slice(0, 40)}" ${worst.toFixed(2)} to 1 (${colour}) at ${location.pathname}`,
      )
  }
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  for (let text = walker.nextNode(); text; text = walker.nextNode()) {
    const words = text.textContent.trim()
    const el = text.parentElement
    if (!words || !el || el.closest('script, style, option, [data-receipt-print]')) continue
    measure(el, words, getComputedStyle(el).color)
  }
  for (const box of document.querySelectorAll('input, textarea, select')) {
    if (box.matches('[type="checkbox"], [type="radio"], [type="file"]')) continue
    if (box.value) measure(box, 'typed words', getComputedStyle(box).color)
    else if (box.placeholder)
      measure(box, `example: ${box.placeholder}`, getComputedStyle(box, '::placeholder').color)
  }
  return [...found]
}

// ===== 2. LOOK=light or LOOK=dark: any check, in that look, measured =========
export const faintSeen = new Set()

export function watched(chromium, look) {
  const launch = async (...args) => {
    const browser = await chromium.launch(...args)
    const make = browser.newContext.bind(browser)
    browser.newContext = async (...options) => {
      const context = await make(...options)
      await context.addInitScript(`
        try { localStorage.setItem('${LOOK_KEY}', '${look}') } catch {}
        setInterval(() => {
          if (!document.querySelector('[data-staff]')) return
          for (const line of (${faintWords})()) console.info('FAINT ' + line)
        }, 300)`)
      context.on('console', (message) => {
        if (message.text().startsWith('FAINT ')) faintSeen.add(message.text())
      })
      return context
    }
    return browser
  }
  return { launch }
}
